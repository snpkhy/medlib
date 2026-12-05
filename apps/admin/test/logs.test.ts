import type { Catalog, LogEntry } from "@medlib/shared";
import { afterEach, describe, expect, it } from "vitest";
import { dateAndTime, describeLog } from "../src/lib/logs";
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
  it("splits a saved question into what happened and where, and links to it", () => {
    expect(describeLog(entry({}), catalog)).toEqual({
      what: "Збережено",
      where: "Питання 1.1 у темі «Кістки»",
      detail: null,
      open: { name: "question", subjectId: "anatomy", topicId: "topic1", n: "1.1" },
    });
  });

  it("does not link to something that was deleted", () => {
    const view = describeLog(entry({ method: "DELETE", target: "admin/subjects/latin" }), catalog);
    expect(view.what).toBe("Видалено");
    expect(view.where).toBe("Предмет «latin»");
    expect(view.open).toBeNull();
  });

  it("explains a refused change in plain words", () => {
    const forbidden = describeLog(
      entry({ level: "warn", status: 403, message: "your role cannot change content" }),
      catalog,
    );
    expect(forbidden.what).toBe("Не вдалося зберегти");
    expect(forbidden.where).toBe("Питання 1.1 у темі «Кістки»");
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
    const access = describeLog(entry({ target: "admin/users/a%40b.com" }), catalog);
    expect([access.what, access.where]).toEqual([
      "Надано або змінено доступ",
      "Користувач a@b.com",
    ]);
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
      "Вхід в адмінку",
    ]);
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
    expect([failure.what, failure.where]).toEqual(["Збій на сервері", "Список предметів"]);
    expect(failure.detail).toContain("D1 is down");
  });

  it("speaks English and uses English names when there are any", () => {
    setLang("en");
    const subject = describeLog(entry({ target: "admin/subjects/anatomy" }), catalog);
    expect([subject.what, subject.where]).toEqual(["Saved", "Subject “Anatomy”"]);
    expect(describeLog(entry({}), catalog).where).toBe("Question 1.1 in the topic “Кістки”");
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
