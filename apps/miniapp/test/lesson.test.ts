import { describe, expect, it } from "vitest";
import { lessonCards, lessonPath, parseLessonPath, topicEntry } from "../src/lib/lesson";
import type { TopicData } from "../src/lib/types";

const topic: TopicData = {
  id: "t1",
  subjectId: "anatomy",
  num: "1",
  title: { uk: "Тема" },
  questions: [
    {
      id: "anatomy/t1/1",
      n: "1",
      q: "Питання?",
      o: ["A", "B", "C"],
      e: ["чому A", "чому B", "чому C"],
      a: 1,
      en: { q: "Question?", o: ["a", "b", "c"], e: ["why a", "why b", "why c"] },
    },
    { id: "anatomy/t1/2", n: "2", q: "Друге?", o: ["X", "Y"], e: ["чому X", "чому Y"], a: 0 },
  ],
};

describe("topicEntry", () => {
  it("opens a lesson first in the browser", () => {
    expect(topicEntry(false)).toBe("lesson");
  });

  it("opens the test right away in Telegram", () => {
    expect(topicEntry(true)).toBe("test");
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

describe("lessonCards", () => {
  it("shows the right answer with its explanation and keeps the other options", () => {
    expect(lessonCards(topic, "uk")).toEqual([
      {
        id: "anatomy/t1/1",
        n: "1",
        question: "Питання?",
        answer: { i: 1, text: "B", why: "чому B" },
        others: [
          { i: 0, text: "A", why: "чому A" },
          { i: 2, text: "C", why: "чому C" },
        ],
      },
      {
        id: "anatomy/t1/2",
        n: "2",
        question: "Друге?",
        answer: { i: 0, text: "X", why: "чому X" },
        others: [{ i: 1, text: "Y", why: "чому Y" }],
      },
    ]);
  });

  it("uses the English text when there is one and falls back to Ukrainian", () => {
    const [first, second] = lessonCards(topic, "en");
    expect(first?.question).toBe("Question?");
    expect(first?.answer).toEqual({ i: 1, text: "b", why: "why b" });
    expect(second?.question).toBe("Друге?");
  });
});
