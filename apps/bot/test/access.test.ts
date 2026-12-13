import { env } from "cloudflare:workers";
import type { ChatMember, Update } from "grammy/types";
import { beforeEach, describe, expect, it } from "vitest";
import { createBot } from "../src/bot";
import { parseConfig } from "../src/env";
import { checkMembership, isChannelMember } from "../src/services/membership";
import { texts } from "../src/texts";

const CHANNEL = -1001;
const ADMIN = 7;
const USER = 42;
const T0 = 1_800_000_000;
const TTL = 3600;

const user = { id: USER, is_bot: false, first_name: "U" };
const member = (status: string, extra: object = {}) => ({ status, user, ...extra }) as ChatMember;

type Reply = { ok: true; result: unknown } | { ok: false; error_code: number; description: string };
type Responses = Record<string, Reply | ((payload: Record<string, unknown>) => Reply)>;

const ok = (result: unknown): Reply => ({ ok: true, result });
const fail = (error_code: number, description: string): Reply => ({
  ok: false,
  error_code,
  description,
});

/** Sends one update through the bot; Telegram answers from `responses` (default `true`). */
async function send(
  update: Omit<Update, "update_id">,
  responses: Responses = {},
  vars: Record<string, string> = {},
) {
  const config = parseConfig({
    ...env,
    CHANNEL_ID: `${CHANNEL}`,
    ADMIN_IDS: `${ADMIN}`,
    PROTECT_CONTENT: "true",
    ...vars,
  });
  const bot = createBot(config, env.DB);
  bot.botInfo = { id: 1, is_bot: true, first_name: "B", username: "b" } as typeof bot.botInfo;
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    const body = payload as Record<string, unknown>;
    calls.push({ method, payload: body });
    const response = responses[method] ?? ok(true);
    return (typeof response === "function" ? response(body) : response) as never;
  });
  await bot.handleUpdate({ update_id: 1, ...update });
  return calls;
}

const privateChat = (from: number) => ({ id: from, type: "private" as const, first_name: "U" });
const text = (from: number, value: string) =>
  ({
    message: {
      message_id: 10,
      date: 0,
      chat: privateChat(from),
      from: { ...user, id: from },
      text: value,
      ...(value.startsWith("/")
        ? { entities: [{ type: "bot_command", offset: 0, length: value.length }] }
        : {}),
    },
  }) as Omit<Update, "update_id">;
const tap = (from: number, data: string) =>
  ({
    callback_query: {
      id: "cb",
      chat_instance: "ci",
      from: { ...user, id: from },
      data,
      message: { message_id: 11, date: 0, chat: privateChat(from), text: "menu" },
    },
  }) as Omit<Update, "update_id">;

const asMember = { getChatMember: ok(member("member")) };
const methods = (calls: { method: string }[]) => calls.map((c) => c.method);

async function cached(userId: number) {
  return env.DB.prepare("SELECT is_member, checked_at FROM membership_cache WHERE user_id = ?")
    .bind(userId)
    .first<{ is_member: number; checked_at: number }>();
}

async function addMaterial(messageId: number, album: string | null = null): Promise<number> {
  const row = await env.DB.prepare(
    "INSERT INTO materials (message_id, media_group_id, title) VALUES (?, ?, 'T') RETURNING id",
  )
    .bind(messageId, album)
    .first<{ id: number }>();
  if (!row) throw new Error("material not stored");
  return row.id;
}

async function deleted() {
  const { results } = await env.DB.prepare(
    "SELECT message_id FROM materials WHERE is_deleted = 1 ORDER BY message_id",
  ).all<{ message_id: number }>();
  return results.map((r) => r.message_id);
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM materials"),
    env.DB.prepare("DELETE FROM membership_cache"),
  ]);
});

describe("isChannelMember", () => {
  it.each([
    ["creator", {}, true],
    ["administrator", {}, true],
    ["member", {}, true],
    ["restricted", { is_member: true }, true],
    ["restricted", { is_member: false }, false],
    ["left", {}, false],
    ["kicked", {}, false],
  ])("%s %o is a member: %s", (status, extra, expected) => {
    expect(isChannelMember(member(status, extra))).toBe(expected);
  });
});

describe("checkMembership", () => {
  const counting = (status: string) => {
    const asked: number[] = [];
    const getMember = async (userId: number) => {
      asked.push(userId);
      return member(status);
    };
    return { asked, getMember };
  };

  it("asks Telegram once and reuses a cached member until the TTL runs out", async () => {
    const { asked, getMember } = counting("member");
    const check = (now: number) => checkMembership(env.DB, getMember, USER, TTL, now);

    expect(await check(T0)).toBe(true);
    expect(await check(T0 + TTL - 1)).toBe(true);
    expect(asked).toEqual([USER]);
    expect(await cached(USER)).toEqual({ is_member: 1, checked_at: T0 });

    expect(await check(T0 + TTL)).toBe(true);
    expect(asked).toEqual([USER, USER]);
    expect(await cached(USER)).toEqual({ is_member: 1, checked_at: T0 + TTL });
  });

  it("stores a non-member but asks again next time, so a user who just joined gets in", async () => {
    const left = counting("left");
    expect(await checkMembership(env.DB, left.getMember, USER, TTL, T0)).toBe(false);
    expect(await cached(USER)).toEqual({ is_member: 0, checked_at: T0 });

    const joined = counting("member");
    expect(await checkMembership(env.DB, joined.getMember, USER, TTL, T0 + 1)).toBe(true);
    expect(joined.asked).toEqual([USER]);
  });

  it("drops a cached member who has left once the TTL runs out", async () => {
    await checkMembership(env.DB, counting("member").getMember, USER, TTL, T0);
    expect(await checkMembership(env.DB, counting("kicked").getMember, USER, TTL, T0 + TTL)).toBe(
      false,
    );
  });
});

describe("access control", () => {
  it("tells a non-member how to join and handles nothing else", async () => {
    const calls = await send(text(USER, "/start"), { getChatMember: ok(member("left")) });
    expect(methods(calls)).toEqual(["getChatMember", "sendMessage"]);
    expect(calls[0]?.payload).toMatchObject({ chat_id: CHANNEL, user_id: USER });
    expect(calls[1]?.payload).toMatchObject({ chat_id: USER, text: texts.notMember });
    expect(texts.notMember).toMatch(/учасникам каналу/);
    expect(texts.notMember).toMatch(/\/start/);
  });

  it("adds a join button to the refusal when an invite link is set", async () => {
    const url = "https://t.me/+AbC_123";
    const calls = await send(
      text(USER, "/start"),
      { getChatMember: ok(member("left")) },
      { CHANNEL_INVITE_URL: url },
    );
    const payload = calls[1]?.payload;
    expect(JSON.parse(JSON.stringify(payload?.reply_markup ?? null))).toEqual({
      inline_keyboard: [[{ text: "Приєднатися до каналу", url }]],
    });
    expect(payload?.text).toMatch(/учасникам каналу/);
    expect(payload?.text).toMatch(/\/start/);
    expect(payload?.text).not.toMatch(/адміністратора/);
  });

  it("sends the refusal without a button when no invite link is set", async () => {
    const calls = await send(
      text(USER, "/start"),
      { getChatMember: ok(member("left")) },
      { CHANNEL_INVITE_URL: "" },
    );
    expect(calls[1]?.payload).toEqual({ chat_id: USER, text: texts.notMember });
  });

  it("lets a member in", async () => {
    const calls = await send(text(USER, "/help"), asMember);
    expect(methods(calls)).toEqual(["getChatMember", "sendMessage"]);
    expect(calls[1]?.payload).toMatchObject({ text: texts.help });
  });

  it("does not check admins", async () => {
    const calls = await send(text(ADMIN, "/help"));
    expect(methods(calls)).toEqual(["sendMessage"]);
  });

  it("treats a user Telegram does not know in the channel as a non-member", async () => {
    const calls = await send(text(USER, "/help"), {
      getChatMember: fail(400, "Bad Request: user not found"),
    });
    expect(calls.at(-1)?.payload).toMatchObject({ text: texts.notMember });
  });

  it("replies with a neutral error when Telegram cannot check membership", async () => {
    const calls = await send(text(USER, "/help"), {
      getChatMember: fail(400, "Bad Request: chat not found"),
    });
    expect(calls.at(-1)?.payload).toMatchObject({ chat_id: USER, text: texts.genericError });
    expect(await cached(USER)).toBeNull();
  });

  it("stops the spinner when the membership check fails on a button tap", async () => {
    const id = await addMaterial(5);
    const calls = await send(tap(USER, `d:${id}`), {
      getChatMember: fail(429, "Too Many Requests: retry after 5"),
    });
    expect(methods(calls)).toContain("answerCallbackQuery");
    expect(calls.at(-1)?.payload).toMatchObject({ chat_id: USER, text: texts.genericError });
  });

  it("stops the spinner and sends no material when a non-member taps one", async () => {
    const id = await addMaterial(5);
    const calls = await send(tap(USER, `d:${id}`), { getChatMember: ok(member("kicked")) });
    expect(methods(calls)).toEqual(["getChatMember", "answerCallbackQuery", "sendMessage"]);
    expect(calls[2]?.payload).toMatchObject({ text: texts.notMember });
  });
});

describe("delivery", () => {
  it("copies a single post from the channel with protect_content", async () => {
    const id = await addMaterial(5);
    const calls = await send(tap(USER, `d:${id}`), asMember);
    expect(calls.slice(1)).toEqual([
      { method: "answerCallbackQuery", payload: { callback_query_id: "cb" } },
      {
        method: "copyMessage",
        payload: { chat_id: USER, from_chat_id: CHANNEL, message_id: 5, protect_content: true },
      },
    ]);
  });

  it("does not protect the copy when PROTECT_CONTENT is false", async () => {
    const id = await addMaterial(5);
    const calls = await send(tap(USER, `d:${id}`), asMember, { PROTECT_CONTENT: "false" });
    expect(calls.at(-1)?.payload).toMatchObject({ protect_content: false });
  });

  it("copies a whole album in order whichever item was tapped", async () => {
    await addMaterial(7, "alb");
    const second = await addMaterial(8, "alb");
    await addMaterial(6, "alb");
    await addMaterial(9, "other");
    const copied = { copyMessages: ok([{ message_id: 1 }, { message_id: 2 }, { message_id: 3 }]) };
    const calls = await send(tap(USER, `d:${second}`), { ...asMember, ...copied });
    expect(calls.at(-1)).toEqual({
      method: "copyMessages",
      payload: {
        chat_id: USER,
        from_chat_id: CHANNEL,
        message_ids: [6, 7, 8],
        protect_content: true,
      },
    });
  });

  it("marks a post deleted from the channel and stops offering it", async () => {
    const id = await addMaterial(5);
    const gone = { copyMessage: fail(400, "Bad Request: message to copy not found") };
    const calls = await send(tap(USER, `d:${id}`), { ...asMember, ...gone });
    expect(calls.at(-1)).toMatchObject({
      method: "sendMessage",
      payload: { chat_id: USER, text: texts.materialGone },
    });
    expect(await deleted()).toEqual([5]);

    const again = await send(tap(USER, `d:${id}`), asMember);
    expect(methods(again)).toEqual(["answerCallbackQuery", "sendMessage"]);
    expect(again.at(-1)?.payload).toMatchObject({ text: texts.materialGone });
  });

  it("marks the whole album deleted when none of its posts can be copied", async () => {
    const id = await addMaterial(6, "alb");
    await addMaterial(7, "alb");
    await addMaterial(9);
    await send(tap(USER, `d:${id}`), { ...asMember, copyMessages: ok([]) });
    expect(await deleted()).toEqual([6, 7]);
  });

  it("does not send a hidden or unknown material", async () => {
    const id = await addMaterial(5);
    await env.DB.prepare("UPDATE materials SET is_hidden = 1").run();
    for (const data of [`d:${id}`, "d:999"]) {
      const calls = await send(tap(USER, data), asMember);
      expect(calls.at(-1)?.payload).toMatchObject({ text: texts.materialGone });
    }
  });

  it("keeps the material and reports a neutral error on any other Telegram failure", async () => {
    const id = await addMaterial(5);
    const calls = await send(tap(USER, `d:${id}`), {
      ...asMember,
      copyMessage: fail(429, "Too Many Requests: retry after 5"),
    });
    expect(calls.at(-1)?.payload).toMatchObject({ text: texts.genericError });
    expect(await deleted()).toEqual([]);
  });
});
