import { Bot } from "grammy";
import type { Config } from "./env";
import { registerStart } from "./handlers/start";
import { texts } from "./texts";

export function createBot(config: Config): Bot {
  const bot = new Bot(config.botToken);

  // The bot works in private chats only (channel posts are handled separately in phase 2).
  const privateChats = bot.chatType("private");
  registerStart(privateChats, config);

  bot.catch(async (err) => {
    console.error("bot error", err.error);
    try {
      if (err.ctx.chat?.type === "private") {
        await err.ctx.reply(texts.genericError);
      }
    } catch (replyErr) {
      console.error("failed to report error to user", replyErr);
    }
  });

  return bot;
}
