import type { Catalog, LogEntry } from "@medlib/shared";
import { afterEach, describe, expect, it } from "vitest";
import { changeText, dateAndTime, describeLog, logReport } from "../src/lib/logs";
import { setLang } from "../src/lib/texts";

const catalog = {
  subjects: [
    {
      id: "anatomy",
      name: { uk: "Анатомія", en: "Anatomy" },
      topics: [{ id: "topic1", num: "1", title: { uk: "Кістки" }, ns: ["1.1"] }],
    },
  ],
  exams: [{ id: "krok1", name: { uk: "КРОК 1" }, subjects: ["anatomy"] }],
} as unknown as Catalog;

function entry(overrides: Partial<LogEntry>): LogEntry {
  return {
    id: 7,
    at: "2026-12-06 10:00:00",
    level: "info",
    actor: "ed@example.com",
    method: "PUT",
    target: "admin/questions/anatomy/topic1/1.1",
    status: 200,
    message: null,
    requestId: "8f2a-ray",
    durationMs: 42,
    action: "updated",
    changes: [{ field: "q" }, { field: "answer", from: "0", to: "2" }],
    details: null,
    ...overrides,
  };
}

afterEach(() => setLang("uk"));

describe("describeLog", () => {
  it("says what changed in a question and where it is", () => {
    expect(describeLog(entry({}), catalog)).toEqual({
      what: "Змінено питання",
      changes: ["Текст питання", "Правильна відповідь: A → C"],
      where: ["Контент", "Анатомія", "Тема 1", "Питання 1.1"],
      detail: null,
      open: { name: "question", subjectId: "anatomy", topicId: "topic1", n: "1.1" },
    });
  });

  it("tells created from saved without changes, and old entries from new", () => {
    const created = describeLog(entry({ action: "created", changes: null }), catalog);
    expect(created.what).toBe("Створено питання");
    expect(created.changes).toEqual([]);
    expect(describeLog(entry({ changes: [] }), catalog).changes).toEqual([
      "Нічого не змінилося: збережено те саме",
    ]);
    expect(describeLog(entry({ action: null, changes: null }), catalog).what).toBe(
      "Збережено зміни",
    );
  });

  it("does not link to something that was deleted", () => {
    const view = describeLog(
      entry({ method: "DELETE", target: "admin/subjects/latin", action: "deleted" }),
      catalog,
    );
    expect(view.what).toBe("Видалено предмет разом з його темами й питаннями");
    expect(view.where).toEqual(["Контент", "latin"]);
    expect(view.open).toBeNull();
  });

  it("explains a refused change in plain words", () => {
    const forbidden = describeLog(
      entry({ level: "warn", status: 403, message: "your role cannot change content" }),
      catalog,
    );
    expect(forbidden.what).toBe("Не вдалося зберегти питання");
    expect(forbidden.detail).toBe("Роль цієї людини не дозволяє таку дію.");
    const invalid = describeLog(
      entry({ level: "warn", status: 400, message: "body must be valid JSON" }),
      catalog,
    );
    expect(invalid.detail).toBe("Дані надійшли пошкодженими. Спробуйте зберегти ще раз.");
    const other = describeLog(
      entry({ level: "warn", status: 400, message: "a must point at an option" }),
      catalog,
    );
    expect(other.detail).toBe("a must point at an option");
  });

  it("describes role changes, strangers and server failures", () => {
    const role = describeLog(
      entry({
        target: "admin/users/a%40b.com",
        changes: [{ field: "role", from: "viewer", to: "editor" }],
      }),
      catalog,
    );
    expect(role).toMatchObject({
      what: "Змінено роль користувача",
      changes: ["Роль: Перегляд → Редактор"],
      where: ["Користувачі", "a@b.com"],
    });
    const stranger = describeLog(
      entry({
        level: "warn",
        status: 403,
        method: "GET",
        target: "admin/me",
        actor: "x@gmail.com",
        message: "signed in, but not a user of the admin",
      }),
      catalog,
    );
    expect([stranger.what, stranger.where]).toEqual([
      "Спроба увійти без доступу",
      ["Вхід в адмінку"],
    ]);
    const failure = describeLog(
      entry({ level: "error", status: 500, method: "GET", target: "catalog", actor: null }),
      catalog,
    );
    expect([failure.what, failure.where]).toEqual([
      "Збій сервера: сторінка не завантажилася",
      ["Застосунок студента", "Список предметів"],
    ]);
    expect(describeLog(entry({ level: "error", status: 500, action: null }), catalog).what).toBe(
      "Збій сервера: зміну не збережено",
    );
  });

  it("speaks English and uses English names when there are any", () => {
    setLang("en");
    const subject = describeLog(
      entry({
        target: "admin/subjects/anatomy",
        changes: [{ field: "nameUk", from: "Анатомія", to: "Анатомія людини" }],
      }),
      catalog,
    );
    expect(subject).toMatchObject({
      what: "Subject changed",
      changes: ["Name: Анатомія → Анатомія людини"],
      where: ["Content", "Anatomy"],
    });
  });
});

describe("changeText", () => {
  it("shows places from one and empty values", () => {
    expect(changeText({ field: "position", from: "0", to: "3" })).toBe("Місце в списку: 1 → 4");
    expect(changeText({ field: "nameEn", from: null, to: "Anatomy" })).toBe(
      "Назва англійською: порожньо → Anatomy",
    );
  });
});

describe("logReport", () => {
  it("has everything a developer needs", () => {
    const e = entry({ level: "error", status: 500, message: "D1 is down", details: "Error: x" });
    const report = logReport(e, describeLog(e, catalog));
    expect(report).toContain("MedLib admin log #7");
    expect(report).toContain("Request: PUT /v1/admin/questions/anatomy/topic1/1.1");
    expect(report).toContain("Response: 500 D1 is down");
    expect(report).toContain("Request id: 8f2a-ray");
    expect(report).toContain("Where: Контент > Анатомія > Тема 1 > Питання 1.1");
    expect(report).toContain("Details:\nError: x");
  });
});

describe("dateAndTime", () => {
  it("gives the full date and the time", () => {
    expect(dateAndTime("2026-12-06 09:05:00", "UTC")).toEqual({
      date: "06.12.2026",
      time: "09:05",
      iso: "2026-12-06T09:05:00Z",
    });
    setLang("en");
    expect(dateAndTime("2026-12-06 21:40:00", "UTC")).toMatchObject({
      date: "06/12/2026",
      time: "21:40",
    });
  });

  it("returns null for text it cannot read", () => {
    expect(dateAndTime("yesterday")).toBeNull();
  });
});

describe("lessons and images in the log", () => {
  it("names a lesson change and points at the topic", () => {
    const view = describeLog(
      entry({ target: "admin/lessons/anatomy/topic1", changes: [{ field: "lessonUk" }] }),
      catalog,
    );
    expect(view).toMatchObject({
      what: "Змінено урок теми",
      changes: ["Текст уроку"],
      where: ["Контент", "Анатомія", "Тема 1", "Урок"],
      open: { name: "topic", subjectId: "anatomy", topicId: "topic1" },
    });
  });

  it("calls an image upload an upload, even of a file already stored", () => {
    const key = `${"a".repeat(32)}.png`;
    const view = describeLog(
      entry({ method: "POST", target: `admin/media/${key}`, action: null, changes: null }),
      catalog,
    );
    expect([view.what, view.where]).toEqual([
      "Завантажено картинку для уроку",
      ["Картинки уроків", key],
    ]);
    const refused = describeLog(
      entry({ level: "warn", method: "POST", target: "admin/media", status: 415, message: "x" }),
      catalog,
    );
    expect(refused.what).toBe("Не вдалося завантажити картинку");
  });
});

describe("courses in the log", () => {
  it("names a change of courses on the subject, with the lists", () => {
    const view = describeLog(
      entry({
        target: "admin/subjects/anatomy/courses",
        action: "updated",
        changes: [{ field: "courses", from: null, to: "1,2" }],
      }),
      catalog,
    );
    expect(view).toMatchObject({
      what: "Змінено предмет",
      changes: ["Курси: порожньо → 1, 2"],
      where: ["Контент", "Анатомія"],
      open: { name: "subject", subjectId: "anatomy" },
    });
  });
});
