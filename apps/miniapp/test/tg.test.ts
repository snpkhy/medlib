import { describe, expect, it } from "vitest";
import { displayName } from "../src/lib/tg";

describe("displayName", () => {
  it("treats a name of only blank or invisible characters as no name", () => {
    const blank = [
      "",
      "   ",
      "\u3164",
      "\u115F\u1160",
      "\uFFA0",
      "\u2800",
      "\u200B\u200C\u200D\u2060\uFEFF",
      "\u00AD\u202E",
      " \u00A0\u3164 ",
    ];
    expect(blank.map((name) => displayName(name))).toEqual(blank.map(() => undefined));
  });

  it("keeps a visible name without the spaces around it", () => {
    expect(displayName(" Олена ")).toBe("Олена");
  });

  it("joins only the visible parts of a full name", () => {
    expect(displayName("Олена", "\u3164")).toBe("Олена");
    expect(displayName("\u2800", "Шевченко")).toBe("Шевченко");
    expect(displayName("Олена", "Шевченко")).toBe("Олена Шевченко");
    expect(displayName(undefined, undefined)).toBeUndefined();
  });
});
