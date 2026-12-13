import type { Catalog, SubjectMeta } from "@medlib/shared";
import { describe, expect, it } from "vitest";
import { addCourse, removeCourse, subjectsOffCourse, subjectsOnCourse } from "../src/lib/courses";

const subject = (id: string, courses?: SubjectMeta["courses"]): SubjectMeta => ({
  id,
  name: { uk: id },
  topics: [],
  ...(courses ? { courses } : {}),
});

const catalog: Catalog = {
  subjects: [subject("anatomy", [1, 2]), subject("biology", [1]), subject("latin")],
  exams: [],
};

describe("courses", () => {
  it("lists the subjects of a course in catalog order", () => {
    expect(subjectsOnCourse(catalog, 1).map((s) => s.id)).toEqual(["anatomy", "biology"]);
    expect(subjectsOnCourse(catalog, 2).map((s) => s.id)).toEqual(["anatomy"]);
    expect(subjectsOnCourse(catalog, 6)).toEqual([]);
  });

  it("offers the other subjects to add, including those on no course", () => {
    expect(subjectsOffCourse(catalog, 1).map((s) => s.id)).toEqual(["latin"]);
    expect(subjectsOffCourse(catalog, 2).map((s) => s.id)).toEqual(["biology", "latin"]);
  });

  it("adds a course once and keeps the list in order", () => {
    expect(addCourse(undefined, 3)).toEqual([3]);
    expect(addCourse([1, 4], 2)).toEqual([1, 2, 4]);
    expect(addCourse([1, 2], 2)).toEqual([1, 2]);
  });

  it("removes a course and leaves an empty list when it was the last", () => {
    expect(removeCourse([1, 2], 1)).toEqual([2]);
    expect(removeCourse([1], 1)).toEqual([]);
    expect(removeCourse(undefined, 1)).toEqual([]);
  });
});
