import { InlineKeyboard } from "grammy";
import { texts } from "../texts";

/** @param miniAppUrl when set, adds a button that opens the tests Mini App. */
export function mainMenuKeyboard(miniAppUrl: string | null = null): InlineKeyboard {
  const keyboard = new InlineKeyboard()
    .text(texts.menu.catalog, "m:catalog")
    .row()
    .text(texts.menu.search, "m:search")
    .row();
  if (miniAppUrl) keyboard.webApp(texts.menu.tests, miniAppUrl).row();
  return keyboard.text(texts.menu.help, "m:help");
}

export function noSubjectKeyboard(messageId: number): InlineKeyboard {
  return new InlineKeyboard().text(texts.assignSubject, `a:tag:${messageId}`);
}
