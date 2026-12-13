import { env } from "cloudflare:workers";
import type { Message, Update } from "grammy/types";
import { beforeEach, describe, expect, it } from "vitest";
import { createBot } from "../src/bot";
import { parseConfig } from "../src/env";
import { texts } from "../src/texts";

const CHANNEL = -1001;
const ADMIN = 7;

async function send(update: Omit<Update, "update_id">, db: D1Database = env.DB) {
  const config = parseConfig({ ...env, CHANNEL_ID: `${CHANNEL}`, ADMIN_IDS: `${ADMIN}` });
  const bot = createBot(config, db);
  bot.botInfo = { id: 1, is_bot: true, first_name: "B", username: "b" } as typeof bot.botInfo;
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    return { ok: true, result: true } as never;
  });
  await bot.handleUpdate({ update_id: 1, ...update });
  return calls;
}

function captioned(caption: string) {
  const caption_entities = [...caption.matchAll(/#[\p{L}\p{N}_]+/gu)].map((m) => ({
    type: "hashtag" as const,
    offset: m.index,
    length: m[0].length,
  }));
  return { caption, caption_entities };
}
const doc = (name: string) => ({
  document: { file_id: `id-${name}`, file_unique_id: `u-${name}`, file_name: name },
});
const chat = { id: CHANNEL, type: "channel" as const, title: "Канал" };
const post = (message_id: number, content: Partial<Message>) =>
  send({ channel_post: { message_id, date: 0, chat, ...content } as never });
const edit = (message_id: number, content: Partial<Message>) =>
  send({ edited_channel_post: { message_id, date: 0, edit_date: 1, chat, ...content } as never });
const forward = (from: number, originalId: number, content: Partial<Message>, origin = CHANNEL) =>
  send({
    message: {
      message_id: 100,
      date: 0,
      chat: { id: from, type: "private", first_name: "A" },
      from: { id: from, is_bot: false, first_name: "A" },
      forward_origin: {
        type: "channel",
        date: 0,
        chat: { ...chat, id: origin },
        message_id: originalId,
      },
      ...content,
    } as never,
  });

async function rows() {
  const { results } = await env.DB.prepare(
    `SELECT m.message_id AS id, m.course, m.type, s.slug AS subject, m.tags, m.title, m.caption,
            m.file_id AS file, m.media_group_id AS album
     FROM materials m LEFT JOIN subjects s ON s.id = m.subject_id ORDER BY m.message_id`,
  ).all<Record<string, unknown>>();
  return results;
}
const meta = async () =>
  (await rows()).map((r) => [r.id, r.course, r.subject, r.type, r.tags] as const);
async function found(query: string) {
  const { results } = await env.DB.prepare(
    `SELECT m.message_id AS id FROM materials_fts JOIN materials m ON m.id = materials_fts.rowid
     WHERE materials_fts MATCH ? ORDER BY m.message_id`,
  )
    .bind(query)
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

const TAGGED = "Кістки черепа #2курс #анатомія #лекція";
const tagged = (id: number) => [id, 2, "anatomy", "lecture", "[]"];
const bare = (id: number) => [id, null, null, null, "[]"];

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM materials"),
    env.DB.prepare("DELETE FROM materials_fts"),
  ]);
});

describe("channel posts", () => {
  it("indexes a document with metadata from the hashtags", async () => {
    await post(1, { ...doc("skull.pdf"), ...captioned(`${TAGGED} #крок`) });
    expect(await rows()).toEqual([
      {
        id: 1,
        course: 2,
        subject: "anatomy",
        type: "lecture",
        tags: '["крок"]',
        title: "skull.pdf",
        caption: "Кістки черепа",
        file: "id-skull.pdf",
        album: null,
      },
    ]);
  });

  it("takes the largest photo and the first line of the caption as the title", async () => {
    const size = (id: string, width: number) => ({
      file_id: id,
      file_unique_id: id,
      width,
      height: width,
    });
    await post(1, {
      photo: [size("big", 800), size("small", 90)],
      ...captioned("#анат\nСхема"),
    });
    expect(await rows()).toMatchObject([{ file: "big", title: "Схема", caption: "Схема" }]);
  });

  it("indexes a text-only post, cutting a long title to 120 characters", async () => {
    await post(1, { text: `${"а".repeat(130)}\nдалі` });
    expect(await rows()).toMatchObject([{ file: null, title: "а".repeat(120) }]);
  });

  it("ignores other chats and service messages", async () => {
    await send({
      channel_post: { message_id: 1, date: 0, chat: { ...chat, id: -2 }, text: "x" } as never,
    });
    await post(2, { new_chat_title: "Нова назва" });
    expect(await rows()).toEqual([]);
  });

  it("skips GIFs, which Telegram also sends as documents", async () => {
    const calls = await post(1, {
      animation: { file_id: "g", file_unique_id: "g", width: 1, height: 1, duration: 1 },
      ...doc("funny.mp4"),
      ...captioned(TAGGED),
    });
    expect(await rows()).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("still indexes when a subject has malformed aliases", async () => {
    await env.DB.prepare(
      "INSERT INTO subjects (slug, name, aliases) VALUES ('broken', 'Broken', 'oops')",
    ).run();
    try {
      await post(1, { ...doc("skull.pdf"), ...captioned(TAGGED) });
      expect(await meta()).toEqual([tagged(1)]);
    } finally {
      await env.DB.prepare("DELETE FROM subjects WHERE slug = 'broken'").run();
    }
  });

  it("re-parses an edited post and updates the search index", async () => {
    await post(1, { ...doc("a.pdf"), ...captioned(TAGGED) });
    await edit(1, { ...doc("a.pdf"), ...captioned("#3курс #фарма") });
    expect(await meta()).toEqual([[1, 3, "pharmacology", null, "[]"]]);
    expect(await found("анат*")).toEqual([]);
    expect(await found("фармак*")).toEqual([1]);
  });
});

describe("albums", () => {
  const item = (id: number, caption?: string) =>
    post(id, { media_group_id: "g", ...doc(`${id}.pdf`), ...(caption ? captioned(caption) : {}) });
  const editItem = (id: number, caption: string) =>
    edit(id, { media_group_id: "g", ...doc(`${id}.pdf`), ...captioned(caption) });

  it("copies the caption of the first item to the later ones", async () => {
    await item(1, TAGGED);
    await item(2);
    await item(3);
    expect(await meta()).toEqual([tagged(1), tagged(2), tagged(3)]);
    expect(await found("анат*")).toEqual([1, 2, 3]);
  });

  it("updates the whole album when the caption arrives later", async () => {
    await item(1);
    await item(2, TAGGED);
    await item(3, "Частина 3");
    expect(await meta()).toEqual([tagged(1), tagged(2), tagged(3)]);
    expect(await found("анат*")).toEqual([1, 2, 3]);
  });

  it("updates the whole album when the caption is edited", async () => {
    await item(1, TAGGED);
    await item(2);
    await editItem(1, "#3курс #фарма");
    const pharma = (id: number) => [id, 3, "pharmacology", null, "[]"];
    expect(await meta()).toEqual([pharma(1), pharma(2)]);
  });

  it("keeps the metadata of items that carry their own hashtags", async () => {
    await item(1, TAGGED);
    await item(2, "#модуль2");
    await item(3);
    expect(await meta()).toEqual([tagged(1), [2, null, null, null, '["модуль2"]'], tagged(3)]);
  });

  it("copies the first tagged item whatever order the items arrive in", async () => {
    const pharma = [2, 3, "pharmacology", null, "[]"];
    await item(2, "#3курс #фарма");
    await item(3);
    await item(1, TAGGED);
    expect(await meta()).toEqual([tagged(1), pharma, tagged(3)]);
    await editItem(2, "#3курс #фарма");
    expect(await meta()).toEqual([tagged(1), pharma, tagged(3)]);
  });

  it("clears the whole album when the hashtags are removed", async () => {
    await item(1, TAGGED);
    await item(2);
    await editItem(1, "Кістки черепа");
    expect(await meta()).toEqual([bare(1), bare(2)]);
    expect(await found("анат*")).toEqual([]);
  });
});

describe("posts without a subject", () => {
  it("tells the admins once per new post, not on edits", async () => {
    const first = await post(1, doc("1.pdf"));
    const edited = await edit(1, doc("1.pdf"));
    expect(first).toMatchObject([
      { method: "sendMessage", payload: { chat_id: ADMIN, text: texts.noSubject(1) } },
    ]);
    expect(JSON.stringify(first[0]?.payload.reply_markup)).toContain("a:tag:1");
    expect(edited).toEqual([]);
  });

  // Telegram sends album items one by one, and the hashtags may come with a later one.
  it("does not report album posts", async () => {
    const first = await post(1, { media_group_id: "g", ...doc("1.pdf") });
    const second = await post(2, {
      media_group_id: "g",
      ...doc("2.pdf"),
      ...captioned(TAGGED),
    });
    expect([...first, ...second]).toEqual([]);
  });
});

describe("indexing failures", () => {
  it("tells the admins which post was not stored", async () => {
    const down = {
      prepare: (sql: string) => env.DB.prepare(sql),
      batch: () => Promise.reject(new Error("D1 is down")),
    } as unknown as D1Database;
    const calls = await send(
      { channel_post: { message_id: 5, date: 0, chat, ...doc("a.pdf") } as never },
      down,
    );
    expect(calls).toMatchObject([
      { method: "sendMessage", payload: { chat_id: ADMIN, text: texts.notIndexed(5) } },
    ]);
  });
});

describe("assign-subject button", () => {
  const press = (from: number) =>
    send({
      callback_query: {
        id: "1",
        chat_instance: "1",
        data: "a:tag:1",
        from: { id: from, is_bot: false, first_name: "A" },
        message: { message_id: 5, date: 0, chat: { id: from, type: "private", first_name: "A" } },
      } as never,
    });

  it("answers admins only", async () => {
    // A channel member, so only the admin check can turn the press away.
    await env.DB.prepare(
      "INSERT OR REPLACE INTO membership_cache (user_id, is_member, checked_at) VALUES (8, 1, ?)",
    )
      .bind(Math.floor(Date.now() / 1000))
      .run();
    expect(await press(ADMIN)).toMatchObject([
      { method: "answerCallbackQuery", payload: { text: texts.comingSoon } },
    ]);
    expect(await press(8)).toEqual([]);
  });
});

describe("import by forwarding", () => {
  const content = { ...doc("old.pdf"), ...captioned(TAGGED) };

  it("indexes a post forwarded by an admin under its channel message id", async () => {
    const calls = await forward(ADMIN, 42, content);
    expect(await meta()).toEqual([tagged(42)]);
    expect(calls).toMatchObject([
      { method: "setMessageReaction", payload: { reaction: [{ emoji: "👍" }] } },
    ]);
  });

  it("marks an imported post without a subject with a different reaction", async () => {
    const calls = await forward(ADMIN, 42, { text: "Старий пост" });
    expect(calls).toMatchObject([{ payload: { reaction: [{ emoji: "🤔" }] } }]);
  });

  it("tells the admin that a forwarded post has nothing to index", async () => {
    const calls = await forward(ADMIN, 42, { dice: { emoji: "🎲", value: 1 } });
    expect(calls).toMatchObject([
      { method: "setMessageReaction", payload: { reaction: [{ emoji: "🤷" }] } },
    ]);
    expect(await rows()).toEqual([]);
  });

  it("imports nothing from a non-admin or from another channel", async () => {
    // A channel member, so the membership check passes without asking Telegram.
    await env.DB.prepare(
      "INSERT OR REPLACE INTO membership_cache (user_id, is_member, checked_at) VALUES (8, 1, ?)",
    )
      .bind(Math.floor(Date.now() / 1000))
      .run();
    expect(await forward(8, 42, content)).toEqual([]);
    expect(await forward(ADMIN, 42, content, -2)).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  describe("albums", () => {
    // The private chat gives a forwarded album its own media_group_id.
    const item = (id: number, caption?: string) => ({
      media_group_id: "forwarded",
      ...doc(`${id}.pdf`),
      ...(caption ? captioned(caption) : {}),
    });
    const albums = async () => (await rows()).map((r) => r.album);

    it("keeps a forwarded album together", async () => {
      await forward(ADMIN, 1, item(1, TAGGED));
      await forward(ADMIN, 2, item(2));
      expect(await meta()).toEqual([tagged(1), tagged(2)]);
      expect(await albums()).toEqual(["forwarded", "forwarded"]);
    });

    it("adds the rest of a partly indexed album to the stored group", async () => {
      await post(1, { media_group_id: "g", ...doc("1.pdf"), ...captioned(TAGGED) });
      await forward(ADMIN, 1, item(1, TAGGED));
      await forward(ADMIN, 2, item(2));
      expect(await meta()).toEqual([tagged(1), tagged(2)]);
      expect(await albums()).toEqual(["g", "g"]);
    });

    it("returns a partly imported album to its channel group on a channel update", async () => {
      await forward(ADMIN, 100, {
        media_group_id: "fwd",
        ...doc("a.pdf"),
        ...captioned(TAGGED),
      });
      await edit(101, { media_group_id: "real", ...doc("b.pdf") });
      await edit(100, { media_group_id: "real", ...doc("a.pdf"), ...captioned(TAGGED) });
      expect(await meta()).toEqual([tagged(100), tagged(101)]);
      expect((await rows()).map((r) => r.album)).toEqual(["real", "real"]);
    });

    it("moves the items forwarded before the stored one into its group", async () => {
      await post(3, { media_group_id: "g", ...doc("3.pdf") });
      await forward(ADMIN, 1, item(1, TAGGED));
      await forward(ADMIN, 2, item(2));
      await forward(ADMIN, 3, item(3));
      expect(await meta()).toEqual([tagged(1), tagged(2), tagged(3)]);
      expect(await albums()).toEqual(["g", "g", "g"]);
      expect(await found("анат*")).toEqual([1, 2, 3]);
    });
  });

  it("keeps a post in its album when it is forwarded again on its own", async () => {
    await post(1, { media_group_id: "g", ...content });
    await forward(ADMIN, 1, content);
    expect(await rows()).toMatchObject([{ id: 1, album: "g" }]);
  });
});
