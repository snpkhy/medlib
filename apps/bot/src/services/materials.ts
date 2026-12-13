import type { Message } from "grammy/types";
import { parseHashtags } from "../lib/hashtags";
import { readPost } from "../lib/post";
import { listSubjects } from "./subjects";

/** The album of message `?1`; NULL (matching nothing) for a single post. */
const ALBUM = "(SELECT media_group_id FROM materials WHERE message_id = ?1)";

// Run when a post has no hashtags: if it had them before, the posts that copied them lose them.
const CLEAR_ALBUM = `
  UPDATE materials SET subject_id = NULL, course = NULL, type = NULL, tags = '[]'
  WHERE has_hashtags = 0 AND media_group_id =
    (SELECT media_group_id FROM materials WHERE message_id = ?1 AND has_hashtags = 1)`;

// A forwarded album gets a new media_group_id (?15), so the stored one is kept: that of this post,
// or of a post forwarded along with it.
const UPSERT = `
  INSERT INTO materials (message_id, media_group_id, file_id, file_unique_id, file_name,
    mime_type, file_size, title, caption, subject_id, course, type, tags, has_hashtags,
    import_group_id)
  VALUES (?1,
    COALESCE((SELECT media_group_id FROM materials WHERE import_group_id = ?15 LIMIT 1), ?2),
    ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
  ON CONFLICT(message_id) DO UPDATE SET
    media_group_id = COALESCE(materials.media_group_id, excluded.media_group_id),
    file_id = excluded.file_id, file_unique_id = excluded.file_unique_id,
    file_name = excluded.file_name, mime_type = excluded.mime_type,
    file_size = excluded.file_size, title = excluded.title, caption = excluded.caption,
    subject_id = excluded.subject_id, course = excluded.course, type = excluded.type,
    tags = excluded.tags, has_hashtags = excluded.has_hashtags,
    import_group_id = COALESCE(excluded.import_group_id, materials.import_group_id),
    updated_at = datetime('now')`;

// When this post was already stored in an album, the posts forwarded along with it move there.
const JOIN_IMPORT = `
  UPDATE materials SET media_group_id =
    (SELECT media_group_id FROM materials WHERE message_id = ?1)
  WHERE import_group_id = (SELECT import_group_id FROM materials WHERE message_id = ?1)`;

// Posts without hashtags take the metadata of the first post of the album that has them, so the
// result does not depend on the order in which the items arrive.
const SYNC_ALBUM = `
  UPDATE materials SET subject_id = src.subject_id, course = src.course, type = src.type,
    tags = src.tags, updated_at = datetime('now')
  FROM (SELECT media_group_id, subject_id, course, type, tags FROM materials
        WHERE has_hashtags = 1 AND media_group_id = ${ALBUM}
        ORDER BY message_id LIMIT 1) AS src
  WHERE materials.media_group_id = src.media_group_id AND materials.has_hashtags = 0`;

// materials_fts is contentless: its rows are replaced here, in the same transaction.
const SYNC_SEARCH = `
  INSERT OR REPLACE INTO materials_fts (rowid, title, caption, tags, subject_name)
  SELECT m.id, m.title, m.caption, m.tags, s.name
  FROM materials m LEFT JOIN subjects s ON s.id = m.subject_id
  WHERE m.message_id = ?1 OR m.media_group_id = ${ALBUM}`;

const RESULT = `
  SELECT subject_id AS subjectId,
    (SELECT COUNT(*) FROM materials WHERE media_group_id = ${ALBUM}) AS albumSize
  FROM materials WHERE message_id = ?1`;

export interface Indexed {
  subjectId: number | null;
  /** False for the second and later stored posts of an album. */
  firstOfAlbum: boolean;
}

/**
 * Stores or updates the channel post `messageId` from `message` (the post itself or a forward of
 * it). One batch is one transaction, so album items arriving at once cannot miss each other.
 */
export async function indexMessage(
  db: D1Database,
  message: Message,
  messageId: number,
): Promise<Indexed | null> {
  const post = readPost(message);
  if (!post) return null;
  const meta = parseHashtags(post.hashtags, await listSubjects(db));
  const tagged = post.hashtags.length > 0;
  // Only a forward to the bot: its media_group_id says which forwards belong together.
  const importGroup = message.chat.type === "private" ? post.mediaGroupId : null;
  const forMessage = (sql: string) => db.prepare(sql).bind(messageId);

  const results = await db.batch<{ subjectId: number | null; albumSize: number }>([
    ...(tagged ? [] : [forMessage(CLEAR_ALBUM)]),
    db
      .prepare(UPSERT)
      .bind(
        messageId,
        post.mediaGroupId,
        post.fileId,
        post.fileUniqueId,
        post.fileName,
        post.mimeType,
        post.fileSize,
        post.title,
        post.caption,
        meta.subjectId,
        meta.course,
        meta.type,
        JSON.stringify(meta.tags),
        Number(tagged),
        importGroup,
      ),
    ...(importGroup ? [forMessage(JOIN_IMPORT)] : []),
    forMessage(SYNC_ALBUM),
    forMessage(SYNC_SEARCH),
    forMessage(RESULT),
  ]);

  const row = results.at(-1)?.results[0];
  if (!row) throw new Error(`Material ${messageId} was not stored`);
  return { subjectId: row.subjectId, firstOfAlbum: row.albumSize <= 1 };
}
