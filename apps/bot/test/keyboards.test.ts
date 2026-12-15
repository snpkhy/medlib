import { describe, expect, it } from "vitest";
import {
  coursesKeyboard,
  mainMenuKeyboard,
  materialsKeyboard,
  subjectsKeyboard,
  typesKeyboard,
} from "../src/lib/keyboards";

const labels = (url: string | null) =>
  mainMenuKeyboard(url).inline_keyboard.map((row) => row.map((b) => b.text));

describe("mainMenuKeyboard", () => {
  it("has catalog, search and help without a Mini App", () => {
    expect(labels(null)).toEqual([["📚 Каталог"], ["🔍 Пошук"], ["❓ Допомога"]]);
  });

  it("adds a web_app button when the Mini App URL is configured", () => {
    const keyboard = mainMenuKeyboard("https://tests.example.com/");
    expect(labels("https://tests.example.com/")).toEqual([
      ["📚 Каталог"],
      ["🔍 Пошук"],
      ["🧪 Тести"],
      ["❓ Допомога"],
    ]);
    expect(keyboard.inline_keyboard[2]?.[0]).toMatchObject({
      web_app: { url: "https://tests.example.com/" },
    });
  });
});

type Keyboard = ReturnType<typeof mainMenuKeyboard>;
const buttons = (keyboard: Keyboard) =>
  keyboard.inline_keyboard.map((row) =>
    row.map((b) => [b.text, "callback_data" in b ? b.callback_data : ""]),
  );

describe("catalog keyboards", () => {
  it("lists the six courses, then «Без курсу» and the menu", () => {
    expect(buttons(coursesKeyboard())).toEqual([
      [
        ["1 курс", "b:c1"],
        ["2 курс", "b:c2"],
        ["3 курс", "b:c3"],
      ],
      [
        ["4 курс", "b:c4"],
        ["5 курс", "b:c5"],
        ["6 курс", "b:c6"],
      ],
      [["Без курсу", "b:c0"]],
      [["🏠 Меню", "m:menu"]],
    ]);
  });

  it("lists subjects of a course with a way to change the course", () => {
    expect(buttons(subjectsKeyboard(2, [{ id: 1, name: "Анатомія" }]))).toEqual([
      [["Анатомія", "b:c2:s1"]],
      [
        ["🎓 Змінити курс", "b"],
        ["🏠 Меню", "m:menu"],
      ],
    ]);
  });

  it("lists the given types, materials without a type as «Інше»", () => {
    expect(buttons(typesKeyboard(null, 1, ["lecture", null]))).toEqual([
      [["📖 Лекції", "b:c0:s1:tlecture:p0"]],
      [["📁 Інше", "b:c0:s1:t-:p0"]],
      [
        ["⬅️ Назад", "b:c0"],
        ["🏠 Меню", "m:menu"],
      ],
    ]);
  });

  const at = { course: 2, subjectId: 1, type: "lecture" as const };
  const item = (id: number, title: string | null = `Лекція ${id}`) => ({
    id,
    title,
    type: "lecture" as const,
  });

  it("shows materials with a type emoji and only the arrows that lead somewhere", () => {
    const first = buttons(materialsKeyboard(at, { items: [item(5)], page: 0, pages: 3 }));
    expect(first).toEqual([
      [["📖 Лекція 5", "d:5"]],
      [["▶️", "b:c2:s1:tlecture:p1"]],
      [
        ["⬅️ Назад", "b:c2:s1"],
        ["🏠 Меню", "m:menu"],
      ],
    ]);
    const middle = buttons(materialsKeyboard(at, { items: [item(5)], page: 1, pages: 3 }));
    expect(middle[1]).toEqual([
      ["◀️", "b:c2:s1:tlecture:p0"],
      ["▶️", "b:c2:s1:tlecture:p2"],
    ]);
    const last = buttons(materialsKeyboard(at, { items: [item(5)], page: 2, pages: 3 }));
    expect(last[1]).toEqual([["◀️", "b:c2:s1:tlecture:p1"]]);
  });

  it("has no arrows on a single page", () => {
    const rows = buttons(materialsKeyboard(at, { items: [item(5)], page: 0, pages: 1 }));
    expect(rows).toHaveLength(2);
  });

  it("keeps the arrow off the Назад row when the page is past the last one", () => {
    const rows = buttons(materialsKeyboard(at, { items: [], page: 2, pages: 1 }));
    expect(rows[0]).toEqual([["◀️", "b:c2:s1:tlecture:p1"]]);
    expect(rows).toHaveLength(2);
  });

  it("cuts long titles to 40 characters and names untitled materials", () => {
    const rows = buttons(
      materialsKeyboard(at, { items: [item(5, "А".repeat(60)), item(6, null)], page: 0, pages: 1 }),
    );
    expect(rows[0]?.[0]?.[0]).toBe(`📖 ${"А".repeat(39)}…`);
    expect(rows[1]?.[0]?.[0]).toBe("📖 Матеріал #6");
  });
});
