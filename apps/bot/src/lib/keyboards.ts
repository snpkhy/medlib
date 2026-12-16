import { InlineKeyboard } from "grammy";
import { texts } from "../texts";
import {
  type CatalogCourse,
  type CatalogType,
  deliverData,
  encodeBrowse,
  MENU_DATA,
} from "./callback";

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

/** Shown to non-members when an invite link is configured. */
export function joinChannelKeyboard(inviteUrl: string): InlineKeyboard {
  return new InlineKeyboard().url(texts.joinChannel, inviteUrl);
}

export function noSubjectKeyboard(messageId: number): InlineKeyboard {
  return new InlineKeyboard().text(texts.assignSubject, `a:tag:${messageId}`);
}

const MAX_TITLE = 40;

/** A material as one button of the list; an album is one item. */
export interface CatalogItem {
  id: number;
  title: string | null;
  type: CatalogType;
}

/** One page of materials; `page` counts from 0 and `pages` is at least 1. */
export interface CatalogPage {
  items: CatalogItem[];
  page: number;
  pages: number;
}

/** Name of a type with its emoji, as on the type buttons. */
export const typeLabel = (type: CatalogType): string => texts.materialTypes[type ?? "other"];
const typeEmoji = (type: CatalogType) => typeLabel(type).split(" ")[0];

function shortTitle(item: CatalogItem): string {
  const chars = [...(item.title ?? texts.catalog.untitled(item.id))];
  return chars.length > MAX_TITLE ? `${chars.slice(0, MAX_TITLE - 1).join("")}…` : chars.join("");
}

export function coursesKeyboard(): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const course of [1, 2, 3, 4, 5, 6]) {
    keyboard.text(texts.catalog.course(course), encodeBrowse({ level: "subjects", course }));
    if (course % 3 === 0) keyboard.row();
  }
  return keyboard
    .text(texts.catalog.noCourse, encodeBrowse({ level: "subjects", course: null }))
    .row()
    .text(texts.catalog.menu, MENU_DATA);
}

export function subjectsKeyboard(
  course: CatalogCourse,
  subjects: readonly { id: number; name: string }[],
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const { id, name } of subjects) {
    keyboard.text(name, encodeBrowse({ level: "types", course, subjectId: id })).row();
  }
  return keyboard
    .text(texts.catalog.changeCourse, encodeBrowse({ level: "courses" }))
    .text(texts.catalog.menu, MENU_DATA);
}

export function typesKeyboard(
  course: CatalogCourse,
  subjectId: number,
  types: readonly CatalogType[],
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const type of types) {
    const data = encodeBrowse({ level: "materials", course, subjectId, type, page: 0 });
    keyboard.text(typeLabel(type), data).row();
  }
  return keyboard
    .text(texts.catalog.back, encodeBrowse({ level: "subjects", course }))
    .text(texts.catalog.menu, MENU_DATA);
}

export function materialsKeyboard(
  at: { course: CatalogCourse; subjectId: number; type: CatalogType },
  list: CatalogPage,
): InlineKeyboard {
  const { course, subjectId, type } = at;
  const keyboard = new InlineKeyboard();
  for (const item of list.items) {
    keyboard.text(`${typeEmoji(item.type)} ${shortTitle(item)}`, deliverData(item.id)).row();
  }
  const toPage = (page: number) =>
    encodeBrowse({ level: "materials", course, subjectId, type, page });
  const hasPrevious = list.page > 0;
  const hasNext = list.page < list.pages - 1;
  if (hasPrevious) keyboard.text(texts.catalog.previous, toPage(list.page - 1));
  if (hasNext) keyboard.text(texts.catalog.next, toPage(list.page + 1));
  if (hasPrevious || hasNext) keyboard.row();
  return keyboard
    .text(texts.catalog.back, encodeBrowse({ level: "types", course, subjectId }))
    .text(texts.catalog.menu, MENU_DATA);
}
