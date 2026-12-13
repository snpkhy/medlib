import type { ChatTypeContext, Composer, Context } from "grammy";
import { texts } from "../texts";

export function registerAdmin(composer: Composer<ChatTypeContext<Context, "private">>): void {
  // Placeholder until /untagged (phase 6) lands.
  composer.callbackQuery(/^a:tag:/, (ctx) => ctx.answerCallbackQuery({ text: texts.comingSoon }));
}
