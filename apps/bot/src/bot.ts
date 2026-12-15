import { Bot } from "grammy";
import type { Config } from "./env";
import { registerAdmin } from "./handlers/admin";
import { registerChannel } from "./handlers/channel";
import { registerStart } from "./handlers/start";
import { texts } from "./texts";

export function createBot(config: Config, db: D1Database): Bot {
  const bot = new Bot(config.botToken);

  registerChannel(bot, config, db);

  // Everything users send is handled in private chats only.
  const privateChats = bot.chatType("private");
  // Before the commands, so a forwarded post that starts with one is imported, not run.
  registerAdmin(privateChats, config, db);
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
