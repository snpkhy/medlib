import { Bot, type BotError } from "grammy";
import type { Config } from "./env";
import { registerAccess } from "./handlers/access";
import { registerAdmin } from "./handlers/admin";
import { registerCatalog } from "./handlers/catalog";
import { registerChannel } from "./handlers/channel";
import { registerDelivery } from "./handlers/delivery";
import { registerStart } from "./handlers/start";
import { texts } from "./texts";

async function reportError(err: BotError): Promise<void> {
  console.error("bot error", err.error);
  try {
    if (err.ctx.chat?.type === "private") {
      // A failure before the handler answers the tap would leave the button spinning. Telegram
      // rejects a second answer, which is harmless here.
      if (err.ctx.callbackQuery) await err.ctx.answerCallbackQuery().catch(() => undefined);
      await err.ctx.reply(texts.genericError);
    }
  } catch (replyErr) {
    console.error("failed to report error to user", replyErr);
  }
}

export function createBot(config: Config, db: D1Database): Bot {
  const bot = new Bot(config.botToken);
  // webhookCallback never calls bot.catch, so handler errors are caught here (SPEC §9).
  const app = bot.errorBoundary(reportError);

  registerChannel(app, config, db);

  // Everything users send is handled in private chats only.
  const privateChats = app.chatType("private");
  registerAccess(privateChats, config, db);
  // Before the commands, so a forwarded post that starts with one is imported, not run.
  registerAdmin(privateChats, config, db);
  registerStart(privateChats, config);
  registerCatalog(privateChats, db);
  registerDelivery(privateChats, config, db);

  return bot;
}
