import { env } from "cloudflare:workers";
import type { InlineKeyboardMarkup, Update } from "grammy/types";
import { beforeEach, describe, expect, it } from "vitest";
import { createBot } from "../src/bot";
import { parseConfig } from "../src/env";
import { courseSubjects, materialsPage, subjectTypes } from "../src/services/catalog";
import { d1CourseStore } from "../src/services/user-course";
import { texts } from "../src/texts";

const CHANNEL = -1001;
const USER = 42;

let nextMessageId = 1;
interface Seed {
  course?: number | null;
  subject?: string | null;
  type?: string | null;
  title?: string;
  album?: string;
  hidden?: boolean;
  deleted?: boolean;
}
/** Stores a material straight in D1 and returns its id. */
async function add(seed: Seed = {}): Promise<number> {
  const row = await env.DB.prepare(
    `INSERT INTO materials (message_id, media_group_id, title, subject_id, course, type,
       is_hidden, is_deleted)
     VALUES (?, ?, ?, (SELECT id FROM subjects WHERE slug = ?), ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      nextMessageId++,
      seed.album ?? null,
      seed.title ?? "Матеріал",
      seed.subject === undefined ? "anatomy" : seed.subject,
      seed.course === undefined ? 2 : seed.course,
      seed.type === undefined ? "lecture" : seed.type,
      Number(seed.hidden ?? false),
      Number(seed.deleted ?? false),
    )
    .first<{ id: number }>();
  if (!row) throw new Error("not stored");
  return row.id;
}
const subjectId = async (slug: string) =>
  (
    await env.DB.prepare("SELECT id FROM subjects WHERE slug = ?")
      .bind(slug)
      .first<{ id: number }>()
  )?.id ?? 0;

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM materials"),
    env.DB.prepare("DELETE FROM materials_fts"),
    env.DB.prepare("DELETE FROM membership_cache"),
    env.DB.prepare("DELETE FROM user_course"),
  ]);
});

describe("catalog queries", () => {
  it("lists only subjects with visible materials of the course", async () => {
    await add({ course: 2, subject: "anatomy" });
    await add({ course: 1, subject: "histology" });
    await add({ course: 2, subject: "physiology", hidden: true });
    await add({ course: 2, subject: "biochemistry", deleted: true });
    await add({ course: 2, subject: null });

    expect(await courseSubjects(env.DB, 2)).toEqual([
      { id: await subjectId("anatomy"), name: "Анатомія" },
    ]);
  });

  it("puts materials without a course under the null course only", async () => {
    await add({ course: null, subject: "histology" });
    await add({ course: 1, subject: "anatomy" });

    expect((await courseSubjects(env.DB, null)).map((s) => s.name)).toEqual(["Гістологія"]);
    expect((await courseSubjects(env.DB, 1)).map((s) => s.name)).toEqual(["Анатомія"]);
  });

  it("lists only types that have materials, in a fixed order, untyped last", async () => {
    await add({ type: "tests" });
    await add({ type: null });
    await add({ type: "lecture" });
    await add({ type: "lecture" });
    await add({ type: "textbook", hidden: true });
    await add({ type: "notes", course: 3 });

    expect(await subjectTypes(env.DB, 2, await subjectId("anatomy"))).toEqual([
      "lecture",
      "tests",
      null,
    ]);
  });

  it("pages materials by 8, newest first, an album as one item", async () => {
    const ids: number[] = [];
    for (let i = 1; i <= 16; i++) ids.push(await add({ title: `Лекція ${i}` }));
    const album = await add({ title: "Альбом", album: "g1" });
    await add({ title: "Альбом 2", album: "g1" });
    const at = { course: 2, subjectId: await subjectId("anatomy"), type: "lecture" as const };
    const newest = [...ids].reverse();

    const first = await materialsPage(env.DB, at, 0);
    expect(first.pages).toBe(3);
    expect(first.items[0]).toEqual({ id: album, title: "Альбом", type: "lecture" });
    expect(first.items.map((m) => m.id)).toEqual([album, ...newest.slice(0, 7)]);
    const last = await materialsPage(env.DB, at, 2);
    expect(last).toEqual({
      page: 2,
      pages: 3,
      items: [{ id: ids[0], title: "Лекція 1", type: "lecture" }],
    });
  });

  it("moves a page past the end to the last page", async () => {
    await add();
    const at = { course: 2, subjectId: await subjectId("anatomy"), type: "lecture" as const };

    expect(await materialsPage(env.DB, at, 5)).toMatchObject({ page: 0, pages: 1 });
  });

  it("returns an empty first page when nothing is left", async () => {
    await add({ deleted: true });
    const at = { course: null, subjectId: await subjectId("anatomy"), type: null };

    expect(await materialsPage(env.DB, at, 3)).toEqual({ page: 0, pages: 1, items: [] });
  });
});

describe("remembered course", () => {
  it("has no course until one is chosen and keeps the last choice", async () => {
    const store = d1CourseStore(env.DB);
    expect(await store.get(USER)).toBeNull();
    await store.set(USER, 2);
    await store.set(USER, 4);
    expect(await store.get(USER)).toBe(4);
    expect(await store.get(USER + 1)).toBeNull();
  });
});

type Call = { method: string; payload: Record<string, unknown> };
async function send(update: Omit<Update, "update_id">, member = true): Promise<Call[]> {
  const bot = createBot(parseConfig({ ...env, CHANNEL_ID: `${CHANNEL}`, ADMIN_IDS: "" }), env.DB);
  bot.botInfo = { id: 1, is_bot: true, first_name: "B", username: "b" } as typeof bot.botInfo;
  const calls: Call[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    const status = member ? "member" : "left";
    const result = method === "getChatMember" ? { status, user: { id: USER } } : true;
    return { ok: true, result } as never;
  });
  await bot.handleUpdate({ update_id: 1, ...update });
  return calls;
}
const user = { id: USER, is_bot: false, first_name: "U" };
const tap = (data: string, member = true) =>
  send(
    {
      callback_query: {
        id: "cb",
        chat_instance: "ci",
        from: user,
        data,
        message: {
          message_id: 11,
          date: 0,
          chat: { id: USER, type: "private", first_name: "U" },
          text: "menu",
        },
      },
    },
    member,
  );
/** The text and buttons of the message the tap edited. */
function screen(calls: Call[]) {
  const edit = calls.find((c) => c.method === "editMessageText");
  const markup = edit?.payload.reply_markup as InlineKeyboardMarkup | undefined;
  const buttons = (markup?.inline_keyboard ?? [])
    .flat()
    .map((b) => [b.text, "callback_data" in b ? b.callback_data : ""] as const);
  return { text: edit?.payload.text as string | undefined, buttons };
}
const button = (s: ReturnType<typeof screen>, text: string) =>
  s.buttons.find(([label]) => label === text)?.[1];

describe("catalog navigation", () => {
  it("shows a new #2курс #анатомія #лекція post under 2 курс → Анатомія → Лекції", async () => {
    const caption = "Лекція 1. Кістки\n#2курс #анатомія #лекція";
    const entities = [...caption.matchAll(/#\S+/gu)].map((m) => ({
      type: "hashtag" as const,
      offset: m.index,
      length: m[0].length,
    }));
    await send({
      channel_post: {
        message_id: 500,
        date: 0,
        chat: { id: CHANNEL, type: "channel", title: "Канал" },
        document: { file_id: "f", file_unique_id: "u", file_name: "kistky.pdf" },
        caption,
        caption_entities: entities,
      } as never,
    });

    const courses = screen(await tap("m:catalog"));
    expect(courses.text).toBe(texts.catalog.chooseCourse);
    const subjects = screen(await tap(button(courses, "2 курс") ?? ""));
    const types = screen(await tap(button(subjects, "Анатомія") ?? ""));
    const list = screen(await tap(button(types, "📖 Лекції") ?? ""));
    const id = (
      await env.DB.prepare("SELECT id FROM materials WHERE message_id = 500").first<{
        id: number;
      }>()
    )?.id;
    expect(button(list, "📖 kistky.pdf")).toBe(`d:${id}`);
    expect(button(list, "⬅️ Назад")).toBe(button(subjects, "Анатомія"));
  });

  it("opens the catalog at the last chosen course, with a way to change it", async () => {
    await add({ course: 3, subject: "anatomy" });
    await tap("b:c3");

    const subjects = screen(await tap("m:catalog"));
    expect(subjects.text).toContain("3 курс");
    expect(button(subjects, "Анатомія")).toBe(`b:c3:s${await subjectId("anatomy")}`);
    expect(button(subjects, "🎓 Змінити курс")).toBe("b");
    expect(screen(await tap("b")).text).toBe(texts.catalog.chooseCourse);
  });

  it("does not remember «Без курсу» as the user's course", async () => {
    await tap("b:c2");
    await tap("b:c0");
    expect(await d1CourseStore(env.DB).get(USER)).toBe(2);
  });

  it("says so when a course has no materials yet", async () => {
    const empty = screen(await tap("b:c5"));
    expect(empty.text).toContain(texts.catalog.empty);
  });

  it("goes back to the main menu", async () => {
    const menu = screen(await tap("m:menu"));
    expect(menu.text).toBe(texts.start);
    expect(button(menu, "📚 Каталог")).toBe("m:catalog");
  });

  it("answers every tap and ignores broken data", async () => {
    const calls = await tap("b:c9");
    expect(calls.map((c) => c.method)).toContain("answerCallbackQuery");
    expect(screen(calls).text).toBeUndefined();
  });

  it("shows nothing to someone outside the channel", async () => {
    await add();
    const calls = await tap("m:catalog", false);
    expect(screen(calls).text).toBeUndefined();
    expect(calls.find((c) => c.method === "sendMessage")?.payload.text).toBe(texts.notMember);
  });
});
