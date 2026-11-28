import { describe, expect, it } from "vitest";
import { mainMenuKeyboard } from "../src/lib/keyboards";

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
