import type { ChatTypeContext, Composer, Context } from "grammy";
import type { Config } from "../env";
import { mainMenuKeyboard } from "../lib/keyboards";
import { texts } from "../texts";
import { editScreen } from "./catalog";

export function registerStart(
  composer: Composer<ChatTypeContext<Context, "private">>,
  config: Config,
): void {
  const welcome = config.miniAppUrl ? `${texts.start}\n\n${texts.startApp}` : texts.start;

  composer.command("start", (ctx) =>
    ctx.reply(welcome, { reply_markup: mainMenuKeyboard(config.miniAppUrl) }),
  );

  composer.command("help", (ctx) => ctx.reply(texts.help));

  composer.callbackQuery("m:help", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(texts.help);
  });

  composer.callbackQuery("m:menu", async (ctx) => {
    await ctx.answerCallbackQuery();
    await editScreen(ctx, welcome, mainMenuKeyboard(config.miniAppUrl));
  });

  // Placeholder until search (phase 5) lands.
  composer.callbackQuery("m:search", (ctx) => ctx.answerCallbackQuery({ text: texts.comingSoon }));
}
