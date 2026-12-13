import { describe, expect, it } from "vitest";
import {
  courseSubjects,
  examOpensAt,
  hasCourses,
  myCourse,
  needsCoursePick,
  splitByCourse,
} from "../src/lib/course";
import type { Catalog, Course, SubjectMeta } from "../src/lib/types";

const subject = (id: string, courses?: Course[]): SubjectMeta => ({
  id,
  name: { uk: id },
  topics: [],
  ...(courses ? { courses } : {}),
});

const step1 = { id: "step1", name: { uk: "КРОК 1" }, subjects: [] };
const step2 = { id: "step2", name: { uk: "КРОК 2" }, subjects: [] };

const catalog: Catalog = {
  subjects: [
    subject("anatomy", [1, 2]),
    subject("latin", [1]),
    subject("surgery", [4]),
    subject("new"),
  ],
  exams: [step1, step2],
};
/** What the static files look like: no subject has a course. */
const plain: Catalog = { subjects: [subject("anatomy"), subject("latin", [])], exams: [step1] };

const ids = (subjects: SubjectMeta[]) => subjects.map((s) => s.id);

describe("courseSubjects", () => {
  it("keeps the subjects of the course, in catalog order", () => {
    expect(ids(courseSubjects(catalog, 1))).toEqual(["anatomy", "latin"]);
    expect(ids(courseSubjects(catalog, 2))).toEqual(["anatomy"]);
  });

  it("is empty for a course without subjects", () => {
    expect(courseSubjects(catalog, 6)).toEqual([]);
  });
});

describe("splitByCourse", () => {
  it("puts the course's subjects apart from all the others, unmarked ones included", () => {
    const { mine, rest } = splitByCourse(catalog, 1);
    expect(ids(mine)).toEqual(["anatomy", "latin"]);
    expect(ids(rest)).toEqual(["surgery", "new"]);
  });

  it("leaves everything in the rest for a course without subjects", () => {
    const { mine, rest } = splitByCourse(catalog, 6);
    expect(mine).toEqual([]);
    expect(ids(rest)).toEqual(["anatomy", "latin", "surgery", "new"]);
  });
});

describe("a catalog without courses", () => {
  it("is told apart from one with them", () => {
    expect(hasCourses(catalog)).toBe(true);
    expect(hasCourses(plain)).toBe(false);
  });

  it("asks nothing and ignores a course chosen elsewhere", () => {
    expect(needsCoursePick(plain, undefined)).toBe(false);
    expect(myCourse(plain, 1)).toBeNull();
  });
});

describe("the chosen course", () => {
  it("is asked for once: not after a choice or a skip", () => {
    expect(needsCoursePick(catalog, undefined)).toBe(true);
    expect(needsCoursePick(catalog, null)).toBe(false);
    expect(needsCoursePick(catalog, 3)).toBe(false);
  });

  it("is none until the student picks one", () => {
    expect(myCourse(catalog, undefined)).toBeNull();
    expect(myCourse(catalog, null)).toBeNull();
    expect(myCourse(catalog, 3)).toBe(3);
  });
});

describe("examOpensAt", () => {
  it("opens STEP 1 from the 3rd course", () => {
    expect(examOpensAt(step1, 1)).toBe(3);
    expect(examOpensAt(step1, 2)).toBe(3);
    expect(examOpensAt(step1, 3)).toBeNull();
    expect(examOpensAt(step1, 6)).toBeNull();
  });

  it("opens STEP 2 from the 5th course", () => {
    expect(examOpensAt(step2, 4)).toBe(5);
    expect(examOpensAt(step2, 5)).toBeNull();
  });

  it("keeps both open without a course, and any other exam always", () => {
    expect(examOpensAt(step1, null)).toBeNull();
    expect(examOpensAt(step2, null)).toBeNull();
    expect(examOpensAt({ ...step1, id: "latin-final" }, 1)).toBeNull();
  });
});
