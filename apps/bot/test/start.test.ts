import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createBot } from "../src/bot";
import { parseConfig } from "../src/env";
import { texts } from "../src/texts";

async function sendStart(miniAppUrl: string) {
  const bot = createBot(
    parseConfig({
      BOT_TOKEN: "123456:TEST",
      WEBHOOK_SECRET: "test-secret",
      CHANNEL_ID: "-1000000000000",
      ADMIN_IDS: "",
      PROTECT_CONTENT: "false",
      MEMBERSHIP_TTL_SECONDS: "3600",
      MINIAPP_URL: miniAppUrl,
      DB: env.DB,
    }),
    env.DB,
  );
  bot.botInfo = {
    id: 123456,
    is_bot: true,
    first_name: "MedLib",
    username: "medlib_test_bot",
  } as typeof bot.botInfo;

  const sent: { text?: string; reply_markup?: unknown }[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    if (method === "getChatMember") {
      return { ok: true, result: { status: "member", user: { id: 1 } } } as never;
    }
    sent.push(payload as (typeof sent)[number]);
    return { ok: true, result: true } as never;
  });

  await bot.handleUpdate({
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: 1, type: "private", first_name: "Test" },
      from: { id: 1, is_bot: false, first_name: "Test" },
      text: "/start",
      entities: [{ type: "bot_command", offset: 0, length: 6 }],
    },
  });

  expect(sent).toHaveLength(1);
  return sent[0];
}

describe("/start", () => {
  it("explains what is in the app next to the button that opens it", async () => {
    const reply = await sendStart("https://tests.example.com/");

    for (const section of ["Уроки", "Тести", "КРОК", "Лабораторія"]) {
      expect(reply?.text).toContain(section);
    }
    expect(JSON.stringify(reply?.reply_markup)).toContain(
      '"web_app":{"url":"https://tests.example.com/"}',
    );
  });

  it("does not mention the app when there is no button to open it", async () => {
    const reply = await sendStart("");

    expect(reply?.text).toBe(texts.start);
    expect(JSON.stringify(reply?.reply_markup)).not.toContain("web_app");
  });
});
