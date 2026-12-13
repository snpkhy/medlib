import type {
  CallbackQueryContext,
  ChatTypeContext,
  Composer,
  Context,
  InlineKeyboard,
} from "grammy";
import { type Browse, type CatalogCourse, decodeBrowse } from "../lib/callback";
import {
  coursesKeyboard,
  materialsKeyboard,
  subjectsKeyboard,
  typeLabel,
  typesKeyboard,
} from "../lib/keyboards";
import { isNotModified } from "../lib/telegram-errors";
import { courseSubjects, materialsPage, subjectName, subjectTypes } from "../services/catalog";
import { d1CourseStore } from "../services/user-course";
import { texts } from "../texts";

type Screen = { text: string; keyboard: InlineKeyboard };

const courseName = (course: CatalogCourse) =>
  course === null ? texts.catalog.noCourse : texts.catalog.course(course);

/** Replaces the tapped message with a screen, so navigation stays in one message (SPEC §7.5). */
export async function editScreen(
  ctx: CallbackQueryContext<Context>,
  text: string,
  keyboard: InlineKeyboard,
): Promise<void> {
  try {
    await ctx.editMessageText(text, { reply_markup: keyboard });
  } catch (err) {
    if (!isNotModified(err)) throw err;
  }
}

async function loadScreen(db: D1Database, browse: Browse): Promise<Screen> {
  const { catalog } = texts;
  if (browse.level === "courses")
    return { text: catalog.chooseCourse, keyboard: coursesKeyboard() };

  const { course } = browse;
  if (browse.level === "subjects") {
    const subjects = await courseSubjects(db, course);
    const hint = subjects.length > 0 ? catalog.chooseSubject : catalog.empty;
    return {
      text: `${catalog.path([courseName(course)])}\n\n${hint}`,
      keyboard: subjectsKeyboard(course, subjects),
    };
  }

  const { subjectId } = browse;
  const path = [courseName(course), (await subjectName(db, subjectId)) ?? "?"];
  if (browse.level === "types") {
    const types = await subjectTypes(db, course, subjectId);
    const hint = types.length > 0 ? catalog.chooseType : catalog.empty;
    return {
      text: `${catalog.path(path)}\n\n${hint}`,
      keyboard: typesKeyboard(course, subjectId, types),
    };
  }

  const list = await materialsPage(db, browse, browse.page);
  const hint =
    list.items.length === 0
      ? catalog.empty
      : list.pages > 1
        ? catalog.page(list.page + 1, list.pages)
        : catalog.chooseMaterial;
  return {
    text: `${catalog.path([...path, typeLabel(browse.type)])}\n\n${hint}`,
    keyboard: materialsKeyboard(browse, list),
  };
}

/** Catalog navigation: course → subject → type → materials (SPEC §7.5). */
export function registerCatalog(
  composer: Composer<ChatTypeContext<Context, "private">>,
  db: D1Database,
): void {
  const courses = d1CourseStore(db);
  const show = async (ctx: CallbackQueryContext<Context>, browse: Browse) => {
    const { text, keyboard } = await loadScreen(db, browse);
    await editScreen(ctx, text, keyboard);
  };

  composer.callbackQuery("m:catalog", async (ctx) => {
    await ctx.answerCallbackQuery();
    const course = await courses.get(ctx.from.id);
    await show(ctx, course === null ? { level: "courses" } : { level: "subjects", course });
  });

  composer.callbackQuery(/^b(?::|$)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const browse = decodeBrowse(ctx.callbackQuery.data);
    if (!browse) return;
    // «Без курсу» is a shelf, not a course a student is on.
    if (browse.level === "subjects" && browse.course !== null) {
      await courses.set(ctx.from.id, browse.course);
    }
    await show(ctx, browse);
  });
}
