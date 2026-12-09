import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hasRead,
  lessonKey,
  lessonPath,
  markRead,
  parseLessonPath,
  topicEntry,
} from "../src/lib/lesson";
import { emptyState, parseState } from "../src/lib/progress";

describe("topicEntry", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the lesson first when the topic has one", () => {
    expect(topicEntry({ lesson: true })).toBe("lesson");
  });

  it("opens the test right away without a lesson", () => {
    expect(topicEntry({})).toBe("test");
  });

  it("opens the lesson first in the Telegram Mini App too", async () => {
    vi.resetModules();
    vi.stubGlobal("window", { Telegram: { WebApp: { initData: "x" } } });
    const tg = await import("../src/lib/tg");
    const lesson = await import("../src/lib/lesson");
    expect(tg.inTelegram).toBe(true);
    expect(lesson.topicEntry({ lesson: true })).toBe("lesson");
  });
});

describe("lesson path", () => {
  it("round-trips the subject and topic", () => {
    expect(parseLessonPath(lessonPath("anatomy", "topic22a"))).toEqual({
      subjectId: "anatomy",
      topicId: "topic22a",
    });
  });

  it("ignores other routes", () => {
    expect(parseLessonPath("/subjects")).toBeNull();
    expect(parseLessonPath("/subjects/anatomy")).toBeNull();
    expect(parseLessonPath("/subjects/anatomy/t1/extra")).toBeNull();
    expect(parseLessonPath("/krok/a/b")).toBeNull();
  });
});

describe("read lessons", () => {
  it("remembers a read lesson once", () => {
    const state = markRead(emptyState(), "anatomy", "t1");
    expect(hasRead(state, "anatomy", "t1")).toBe(true);
    expect(hasRead(state, "anatomy", "t2")).toBe(false);
    expect(markRead(state, "anatomy", "t1")).toBe(state);
    expect(state.read).toEqual([lessonKey("anatomy", "t1")]);
  });

  it("keeps them across saves and loads progress saved before lessons", () => {
    const state = markRead(emptyState(), "anatomy", "t1");
    expect(parseState(JSON.stringify(state)).read).toEqual(["anatomy/t1"]);
    const old = { v: 1, q: {}, days: {}, session: null, theme: "auto", lang: null, exams: [] };
    expect(parseState(JSON.stringify(old)).read).toEqual([]);
    expect(parseState(JSON.stringify({ ...old, read: ["a/b", 5] })).read).toEqual(["a/b"]);
  });
});
