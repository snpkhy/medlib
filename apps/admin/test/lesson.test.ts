import { describe, expect, it } from "vitest";
import { applyFormat, insertImage } from "../src/lib/lesson";

const sel = (text: string, from: string, to = from) => {
  const start = text.indexOf(from);
  return [start, to === from ? start + from.length : text.indexOf(to) + to.length] as const;
};

describe("applyFormat", () => {
  it("wraps the selection in bold or italic and keeps it selected", () => {
    const text = "Кістка має окістя.";
    const [s, e] = sel(text, "окістя");
    const bold = applyFormat(text, s, e, "bold", "текст");
    expect(bold.text).toBe("Кістка має **окістя**.");
    expect(bold.text.slice(bold.start, bold.end)).toBe("окістя");
    expect(applyFormat(text, s, e, "italic", "текст").text).toBe("Кістка має *окістя*.");
  });

  it("puts a placeholder into an empty selection", () => {
    const edit = applyFormat("А ", 2, 2, "bold", "текст");
    expect(edit.text).toBe("А **текст**");
    expect(edit.text.slice(edit.start, edit.end)).toBe("текст");
  });

  it("makes a link and selects its address", () => {
    const edit = applyFormat("Дивись тут", 7, 10, "link", "текст");
    expect(edit.text).toBe("Дивись [тут](https://)");
    expect(edit.text.slice(edit.start, edit.end)).toBe("https://");
  });

  it("prefixes every selected line, numbers lists and toggles off", () => {
    const text = "Вступ\nперше\nдруге\nкінець";
    const [s, e] = sel(text, "перше", "друге");
    const list = applyFormat(text, s, e, "list", "пункт");
    expect(list.text).toBe("Вступ\n- перше\n- друге\nкінець");
    expect(applyFormat(list.text, list.start, list.end, "list", "пункт").text).toBe(text);
    expect(applyFormat(text, s, e, "numbered", "пункт").text).toBe(
      "Вступ\n1. перше\n2. друге\nкінець",
    );
  });

  it("swaps one line format for another", () => {
    const edit = applyFormat("# Заголовок", 3, 3, "subheading", "заголовок");
    expect(edit.text).toBe("## Заголовок");
    expect(applyFormat("", 0, 0, "note", "важливо").text).toBe("> важливо");
  });
});

describe("insertImage", () => {
  const key = `${"a".repeat(32)}.png`;
  it("puts the image on its own line between blank lines", () => {
    const edit = insertImage("Перший абзац.", 13, key, "Схема [1]");
    expect(edit.text).toBe(`Перший абзац.\n\n![Схема  1](media/${key})\n`);
    const middle = insertImage("А\n\nБ", 1, key, "");
    expect(middle.text).toBe(`А\n\n![](media/${key})\n\nБ`);
  });
});
