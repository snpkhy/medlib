import { InlineKeyboard } from "grammy";
import { texts } from "../texts";

export function mainMenuKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text(texts.menu.catalog, "m:catalog")
    .row()
    .text(texts.menu.search, "m:search")
    .row()
    .text(texts.menu.help, "m:help");
}
