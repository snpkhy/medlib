import type { Catalog, Question } from "@medlib/shared";
import { describe, expect, it } from "vitest";
import {
  addOption,
  examBody,
  examForm,
  examsUsing,
  nextQuestionNumber,
  questionBody,
  questionForm,
  removeOption,
  subjectBody,
  subjectForm,
  toggle,
  topicBody,
  topicForm,
  userBody,
} from "../src/lib/forms";

const question: Question = {
  id: "anatomy/t1/1",
  n: "1",
  q: "Питання?",
  o: ["A", "B", "C"],
  e: ["чому A", "чому B", ""],
  a: 1,
  en: { q: "Question?", o: ["a", "b", "c"], e: ["why a", "why b", ""] },
};

describe("subjects", () => {
  it("builds a body and drops an empty English name", () => {
    const form = { ...subjectForm(), id: " histology ", nameUk: " Гістологія ", nameEn: " " };
    expect(subjectBody(form, ["anatomy"])).toEqual({
      ok: true,
      value: { id: "histology", body: { name: { uk: "Гістологія" } } },
    });
  });

  it("checks a new id", () => {
    expect(subjectBody({ id: "Bad id", nameUk: "X", nameEn: "" }, [])).toMatchObject({ ok: false });
    expect(subjectBody({ id: "anatomy", nameUk: "X", nameEn: "" }, ["anatomy"])).toEqual({
      ok: false,
      error: 'id "anatomy" is taken',
    });
  });

  it("keeps the id of an existing subject and requires a name", () => {
    const form = subjectForm({
      id: "anatomy",
      name: { uk: "Анатомія", en: "Anatomy" },
      topics: [],
    });
    expect(form).toEqual({ id: "anatomy", nameUk: "Анатомія", nameEn: "Anatomy" });
    expect(subjectBody({ ...form, nameUk: "" })).toEqual({
      ok: false,
      error: "name.uk is required",
    });
  });
});

describe("topics", () => {
  it("sends an empty number as null", () => {
    const form = { ...topicForm(), id: "t2", titleUk: "Тема" };
    expect(topicBody(form, [])).toEqual({
      ok: true,
      value: { id: "t2", body: { num: null, title: { uk: "Тема" } } },
    });
  });

  it("fills the form from a topic", () => {
    expect(topicForm({ id: "t1", num: "1", title: { uk: "Т" }, ns: [] })).toEqual({
      id: "t1",
      num: "1",
      titleUk: "Т",
      titleEn: "",
    });
  });
});

describe("questions", () => {
  it("round-trips a question through the form", () => {
    expect(questionBody(questionForm(question))).toEqual({
      ok: true,
      value: {
        id: "1",
        body: { q: question.q, o: question.o, e: question.e, a: 1, en: question.en },
      },
    });
  });

  it("starts a new question with five empty options and the given number", () => {
    const form = questionForm(undefined, "7");
    expect(form.n).toBe("7");
    expect(form.options).toHaveLength(5);
    expect(form.withEn).toBe(false);
  });

  it("leaves English out when it is off", () => {
    const form = { ...questionForm(question), withEn: false };
    const result = questionBody(form);
    expect(result.ok && "en" in result.value.body).toBe(false);
  });

  it("refuses empty options and a taken number", () => {
    const form = questionForm(undefined, "2");
    expect(questionBody({ ...form, q: "Q?" }, ["1"])).toMatchObject({ ok: false });
    expect(questionBody(questionForm(question), ["1"])).toEqual({
      ok: false,
      error: 'number "1" is taken',
    });
  });

  it("keeps the correct option marked when another is removed", () => {
    const form = questionForm(question); // correct: B (1)
    expect(removeOption(form, 0).a).toBe(0);
    expect(removeOption(form, 0).options.map((o) => o.text)).toEqual(["B", "C"]);
    expect(removeOption(form, 2).a).toBe(1);
    expect(removeOption(form, 1).a).toBe(0);
    expect(addOption(form).options).toHaveLength(4);
  });

  it("suggests the next number", () => {
    expect(nextQuestionNumber([])).toBe("1");
    expect(nextQuestionNumber(["1", "2", "12"])).toBe("13");
    expect(nextQuestionNumber(["1.8", "1.9"])).toBe("1.10");
    expect(nextQuestionNumber(["22a"])).toBe("");
    expect(nextQuestionNumber(["2", "1"])).toBe("");
  });
});

describe("exams", () => {
  const catalog: Catalog = {
    subjects: [],
    exams: [
      { id: "krok1", name: { uk: "КРОК 1" }, subjects: ["anatomy", "histology"] },
      { id: "step1", name: { uk: "STEP 1" }, subjects: ["histology"] },
    ],
  };

  it("needs at least one subject", () => {
    expect(examBody({ ...examForm(), id: "e", nameUk: "Е" }, [])).toEqual({
      ok: false,
      error: "pick at least one subject",
    });
  });

  it("builds a body", () => {
    const form = { ...examForm(catalog.exams[0]), nameEn: "KROK 1" };
    expect(examBody(form)).toEqual({
      ok: true,
      value: {
        id: "krok1",
        body: { name: { uk: "КРОК 1", en: "KROK 1" }, subjects: ["anatomy", "histology"] },
      },
    });
  });

  it("toggles subjects and finds the exams that use one", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
    expect(examsUsing(catalog, "anatomy").map((e) => e.id)).toEqual(["krok1"]);
    expect(examsUsing(catalog, "histology")).toHaveLength(2);
  });
});

describe("users", () => {
  it("normalizes the email and refuses one that already has access", () => {
    expect(userBody({ email: " Ann@Gmail.com ", role: "editor" }, [])).toEqual({
      ok: true,
      value: { email: "ann@gmail.com", role: "editor" },
    });
    expect(userBody({ email: "ann@gmail.com", role: "viewer" }, ["ann@gmail.com"])).toMatchObject({
      ok: false,
    });
    expect(userBody({ email: "ann", role: "viewer" }, [])).toEqual({
      ok: false,
      error: "not an email address",
    });
  });
});
