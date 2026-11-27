import type { ChatTypeContext, Composer, Context } from "grammy";
import { mainMenuKeyboard } from "../lib/keyboards";
import { texts } from "../texts";

export function registerStart(composer: Composer<ChatTypeContext<Context, "private">>): void {
  composer.command("start", (ctx) => ctx.reply(texts.start, { reply_markup: mainMenuKeyboard() }));

  composer.command("help", (ctx) => ctx.reply(texts.help));

  composer.callbackQuery("m:help", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(texts.help);
  });

  // Placeholders until the catalog (phase 4) and search (phase 5) land.
  composer.callbackQuery(["m:catalog", "m:search"], (ctx) =>
    ctx.answerCallbackQuery({ text: texts.comingSoon }),
  );
}
