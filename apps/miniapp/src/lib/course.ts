/**
 * The student's course as a display filter. It hides nothing for good: progress is not split by
 * course, and a catalog without courses (the static files) behaves as if there were none.
 */
import type { Catalog, Course, ExamMeta, SubjectMeta } from "./types";

/** The course each mock exam opens at; an exam not listed here is open to everyone. */
const EXAM_FROM: Partial<Record<string, Course>> = { step1: 3, step2: 5 };

export function hasCourses(catalog: Catalog): boolean {
  return catalog.subjects.some((s) => (s.courses?.length ?? 0) > 0);
}

/** Whether to ask on start: the student has neither chosen a course nor skipped the question. */
export function needsCoursePick(catalog: Catalog, course: Course | null | undefined): boolean {
  return course === undefined && hasCourses(catalog);
}

/** The course to filter by; null = show everything. */
export function myCourse(catalog: Catalog, course: Course | null | undefined): Course | null {
  return hasCourses(catalog) ? (course ?? null) : null;
}

export function courseSubjects(catalog: Catalog, course: Course): SubjectMeta[] {
  return catalog.subjects.filter((s) => s.courses?.includes(course));
}

/** The course the exam opens at, when the student is below it; null = open now. */
export function examOpensAt(exam: ExamMeta, course: Course | null): Course | null {
  const from = EXAM_FROM[exam.id];
  return from !== undefined && course !== null && course < from ? from : null;
}

/** The subject list in two parts: those of the course, then all the others. */
export function splitByCourse(
  catalog: Catalog,
  course: Course,
): { mine: SubjectMeta[]; rest: SubjectMeta[] } {
  return {
    mine: courseSubjects(catalog, course),
    rest: catalog.subjects.filter((s) => !s.courses?.includes(course)),
  };
}
