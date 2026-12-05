import { lessonMedia, parseInline, parseLesson, parseLessonInput } from "@medlib/shared";
import { describe, expect, it } from "vitest";

const key = `${"0123456789abcdef".repeat(2)}.png`;

describe("parseLesson", () => {
  it("reads headings, paragraphs, lists, notes and images", () => {
    const text = [
      "# Будова",
      "Перший рядок",
      "і продовження.",
      "",
      "## Частини",
      "- одна",
      "- друга",
      "  з продовженням",
      "",
      "1. перший",
      "2. другий",
      "",
      "> Запам'ятай це.",
      "",
      `![Схема](media/${key})`,
    ].join("\n");
    expect(parseLesson(text)).toEqual([
      { kind: "heading", level: 2, children: [{ kind: "text", text: "Будова" }] },
      { kind: "paragraph", children: [{ kind: "text", text: "Перший рядок і продовження." }] },
      { kind: "heading", level: 3, children: [{ kind: "text", text: "Частини" }] },
      {
        kind: "list",
        ordered: false,
        items: [[{ kind: "text", text: "одна" }], [{ kind: "text", text: "друга з продовженням" }]],
      },
      {
        kind: "list",
        ordered: true,
        items: [[{ kind: "text", text: "перший" }], [{ kind: "text", text: "другий" }]],
      },
      { kind: "note", children: [{ kind: "text", text: "Запам'ятай це." }] },
      { kind: "image", key, alt: "Схема" },
    ]);
    expect(lessonMedia(text)).toEqual([key]);
  });

  it("keeps an image of an unknown name as text", () => {
    expect(parseLesson("![x](media/../../secret)")[0]?.kind).toBe("paragraph");
    expect(parseLesson("![x](https://evil.example/a.png)")[0]?.kind).toBe("paragraph");
  });
});

describe("parseInline", () => {
  it("reads bold, italic and web links", () => {
    expect(parseInline("a **b** *c* [d](https://e.org/x)")).toEqual([
      { kind: "text", text: "a " },
      { kind: "bold", children: [{ kind: "text", text: "b" }] },
      { kind: "text", text: " " },
      { kind: "italic", children: [{ kind: "text", text: "c" }] },
      { kind: "text", text: " " },
      { kind: "link", href: "https://e.org/x", children: [{ kind: "text", text: "d" }] },
    ]);
  });

  it("leaves unsafe links and lone stars as text", () => {
    expect(parseInline("[x](javascript:alert(1))")).toEqual([
      { kind: "text", text: "[x](javascript:alert(1))" },
    ]);
    expect(parseInline("2 * 3 = 6")).toEqual([{ kind: "text", text: "2 * 3 = 6" }]);
  });
});

describe("parseLessonInput", () => {
  it("trims the text, needs Ukrainian and drops an empty English version", () => {
    expect(parseLessonInput({ uk: " Текст\r\n ", en: "  " })).toEqual({
      ok: true,
      value: { uk: "Текст" },
    });
    expect(parseLessonInput({ uk: "", en: "Text" }).ok).toBe(false);
    expect(parseLessonInput({ uk: "a".repeat(100_001) }).ok).toBe(false);
    expect(parseLessonInput([]).ok).toBe(false);
  });
});
