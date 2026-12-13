import { afterEach, describe, expect, it } from "vitest";
import { nameOf, parseLang, setLang, t } from "../src/lib/texts";

afterEach(() => setLang("uk"));

describe("texts", () => {
  it("reads a saved language and falls back to Ukrainian", () => {
    expect(parseLang("en")).toBe("en");
    expect(parseLang("uk")).toBe("uk");
    expect(parseLang(null)).toBe("uk");
    expect(parseLang("de")).toBe("uk");
  });

  it("switches the texts", () => {
    expect(t.save).toBe("Зберегти");
    setLang("en");
    expect(t.save).toBe("Save");
  });

  it("picks the English name only in English and only when there is one", () => {
    expect(nameOf({ uk: "Анатомія", en: "Anatomy" })).toBe("Анатомія");
    setLang("en");
    expect(nameOf({ uk: "Анатомія", en: "Anatomy" })).toBe("Anatomy");
    expect(nameOf({ uk: "Хімія" })).toBe("Хімія");
  });
});

describe("subject courses", () => {
  it("names the courses of a subject, or says it is on none", () => {
    expect(t.subjectCourses([1, 2])).toBe("Вивчають на курсах: 1, 2");
    expect(t.subjectCourses([])).toBe("Ще не на жодному курсі.");
    setLang("en");
    expect(t.subjectCourses([3])).toBe("Taught on courses: 3");
  });
});
