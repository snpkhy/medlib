/** Channel posts to copy for material `id`: the post, or its whole album in order. */
export async function findDelivery(db: D1Database, id: number): Promise<number[]> {
  const { results } = await db
    .prepare(
      `SELECT m.message_id FROM materials m JOIN materials picked ON picked.id = ?1
       WHERE m.is_hidden = 0 AND m.is_deleted = 0 AND picked.is_hidden = 0
         AND picked.is_deleted = 0
         AND (m.id = picked.id OR m.media_group_id = picked.media_group_id)
       ORDER BY m.message_id`,
    )
    .bind(id)
    .all<{ message_id: number }>();
  return results.map((r) => r.message_id);
}

/** Marks channel posts that no longer exist, so they leave the catalog (SPEC §7.4). */
export async function markDeleted(db: D1Database, messageIds: readonly number[]): Promise<void> {
  await db.batch(
    messageIds.map((messageId) =>
      db
        .prepare(
          "UPDATE materials SET is_deleted = 1, updated_at = datetime('now') WHERE message_id = ?",
        )
        .bind(messageId),
    ),
  );
}
