import {
  isId,
  isQuestionNumber,
  parseCourses,
  parseExam,
  parseQuestion,
  parseSubject,
  parseTopic,
} from "@medlib/shared";
import { describe, expect, it } from "vitest";

const question = {
  q: " Питання? ",
  o: ["A", "B"],
  e: ["чому A", ""],
  a: 1,
};

describe("ids", () => {
  it("accepts lower-case slugs and curriculum numbers", () => {
    expect(isId("topic22a")).toBe(true);
    expect(isId("Topic")).toBe(false);
    expect(isId("../x")).toBe(false);
    expect(isQuestionNumber("1.10")).toBe(true);
    expect(isQuestionNumber("1/2")).toBe(false);
  });
});

describe("parseQuestion", () => {
  it("trims text and keeps empty explanations", () => {
    expect(parseQuestion(question)).toEqual({
      ok: true,
      value: {
        text: { q: "Питання?", o: ["A", "B"], e: ["чому A", ""] },
        a: 1,
        en: null,
        position: null,
      },
    });
  });

  it("needs the answer to point at an option", () => {
    expect(parseQuestion({ ...question, a: 2 }).ok).toBe(false);
    expect(parseQuestion({ ...question, a: 0.5 }).ok).toBe(false);
  });

  it("needs one explanation per option and at least two options", () => {
    expect(parseQuestion({ ...question, e: ["x"] }).ok).toBe(false);
    expect(parseQuestion({ ...question, o: ["A"], e: ["x"], a: 0 }).ok).toBe(false);
    expect(parseQuestion({ ...question, o: ["A", " "] }).ok).toBe(false);
  });

  it("needs the English version to match the options", () => {
    const en = { q: "Q?", o: ["a"], e: ["x"] };
    expect(parseQuestion({ ...question, en }).ok).toBe(false);
    const good = { q: "Q?", o: ["a", "b"], e: ["x", "y"] };
    expect(parseQuestion({ ...question, en: good })).toMatchObject({
      ok: true,
      value: { en: good },
    });
  });

  it("refuses a body that is not an object", () => {
    expect(parseQuestion([1]).ok).toBe(false);
    expect(parseQuestion(null).ok).toBe(false);
  });
});

describe("parseSubject, parseTopic, parseExam", () => {
  it("needs a Ukrainian name and keeps English optional", () => {
    expect(parseSubject({ name: { uk: "Анатомія" } })).toEqual({
      ok: true,
      value: { name: { uk: "Анатомія" }, position: null },
    });
    expect(parseSubject({ name: { en: "Anatomy" } }).ok).toBe(false);
  });

  it("checks the position", () => {
    expect(parseTopic({ title: { uk: "Т" }, position: -1 }).ok).toBe(false);
    expect(parseTopic({ title: { uk: "Т" }, num: "3", position: 2 })).toEqual({
      ok: true,
      value: { num: "3", title: { uk: "Т" }, position: 2 },
    });
  });

  it("drops duplicate exam subjects and refuses bad ids", () => {
    expect(parseExam({ name: { uk: "КРОК 1" }, subjects: ["anatomy", "anatomy"] })).toEqual({
      ok: true,
      value: { name: { uk: "КРОК 1" }, subjects: ["anatomy"], position: null },
    });
    expect(parseExam({ name: { uk: "КРОК 1" }, subjects: ["Bad Id"] }).ok).toBe(false);
  });
});

describe("parseCourses", () => {
  it("accepts courses 1–6 and returns them in order", () => {
    expect(parseCourses({ courses: [2, 1] })).toEqual({ ok: true, value: [1, 2] });
    expect(parseCourses({ courses: [1, 2, 3, 4, 5, 6] })).toEqual({
      ok: true,
      value: [1, 2, 3, 4, 5, 6],
    });
  });

  it("accepts an empty list: the subject is on no course", () => {
    expect(parseCourses({ courses: [] })).toEqual({ ok: true, value: [] });
  });

  it("refuses courses outside 1–6", () => {
    expect(parseCourses({ courses: [0] }).ok).toBe(false);
    expect(parseCourses({ courses: [7] }).ok).toBe(false);
    expect(parseCourses({ courses: [-1] }).ok).toBe(false);
  });

  it("refuses a course given twice", () => {
    expect(parseCourses({ courses: [1, 1] })).toEqual({
      ok: false,
      error: "courses must not repeat a course",
    });
  });

  it("refuses anything but whole numbers in a list", () => {
    expect(parseCourses({ courses: [1.5] }).ok).toBe(false);
    expect(parseCourses({ courses: ["1"] }).ok).toBe(false);
    expect(parseCourses({ courses: 1 }).ok).toBe(false);
    expect(parseCourses({}).ok).toBe(false);
    expect(parseCourses([1]).ok).toBe(false);
  });
});
