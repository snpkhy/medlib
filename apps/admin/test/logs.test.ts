import type { Catalog, LogEntry } from "@medlib/shared";
import { afterEach, describe, expect, it } from "vitest";
import { describeLog, timeAgo } from "../src/lib/logs";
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
    id: 1,
    at: "2026-12-06 10:00:00",
    level: "info",
    actor: "ed@example.com",
    method: "PUT",
    target: "admin/questions/anatomy/topic1/1.1",
    status: 200,
    message: null,
    ...overrides,
  };
}

afterEach(() => setLang("uk"));

describe("describeLog", () => {
  it("names a saved question by its topic and links to it", () => {
    expect(describeLog(entry({}), catalog)).toEqual({
      title: "Збережено питання 1.1 у темі «Кістки»",
      detail: null,
      open: { name: "question", subjectId: "anatomy", topicId: "topic1", n: "1.1" },
    });
  });

  it("does not link to something that was deleted", () => {
    const view = describeLog(entry({ method: "DELETE", target: "admin/subjects/latin" }), catalog);
    expect(view.title).toBe("Видалено предмет «latin»");
    expect(view.open).toBeNull();
  });

  it("explains a refused change in plain words", () => {
    const forbidden = describeLog(
      entry({ level: "warn", status: 403, message: "your role cannot change content" }),
      catalog,
    );
    expect(forbidden.title).toBe("Не вдалося зберегти питання 1.1 у темі «Кістки»");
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

  it("describes access changes, strangers and server failures", () => {
    expect(describeLog(entry({ target: "admin/users/a%40b.com" }), catalog).title).toBe(
      "Надано або змінено доступ: a@b.com",
    );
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
    expect(stranger.title).toBe("Спроба увійти без доступу: x@gmail.com");
    const failure = describeLog(
      entry({
        level: "error",
        status: 500,
        method: "GET",
        target: "catalog",
        actor: null,
        message: "D1 is down",
      }),
      catalog,
    );
    expect(failure.title).toBe("Збій на сервері: список предметів");
    expect(failure.detail).toContain("D1 is down");
  });

  it("speaks English and uses English names when there are any", () => {
    setLang("en");
    expect(describeLog(entry({ target: "admin/subjects/anatomy" }), catalog).title).toBe(
      "Saved subject “Anatomy”",
    );
    expect(describeLog(entry({}), catalog).title).toBe("Saved question 1.1 in the topic “Кістки”");
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  it("is relative for the last day", () => {
    expect(timeAgo("2026-12-06 11:59:40", now)).toBe("щойно");
    expect(timeAgo("2026-12-06 11:55:00", now)).toBe("5 хв тому");
    expect(timeAgo("2026-12-06 09:00:00", now)).toBe("3 год тому");
  });

  it("shows a date for older entries and keeps text it cannot read", () => {
    expect(timeAgo("2026-12-01 09:00:00", now)).toMatch(/1/);
    expect(timeAgo("yesterday", now)).toBe("yesterday");
  });
});
