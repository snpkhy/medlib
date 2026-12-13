/** Which subjects are taught on which course (year of study), for the "Courses" screen. */
import type { Catalog, Course, SubjectMeta } from "@medlib/shared";

/** The subjects on a course, in catalog order. */
export function subjectsOnCourse(catalog: Catalog, course: Course): SubjectMeta[] {
  return catalog.subjects.filter((s) => s.courses?.includes(course));
}

/** The subjects an editor can still add to a course, those on no course included. */
export function subjectsOffCourse(catalog: Catalog, course: Course): SubjectMeta[] {
  return catalog.subjects.filter((s) => !s.courses?.includes(course));
}

/** A subject's courses with one more, each once and in order. */
export function addCourse(courses: readonly Course[] | undefined, course: Course): Course[] {
  return [...new Set([...(courses ?? []), course])].sort((a, b) => a - b);
}

/** A subject's courses without one; empty when it was the last. */
export function removeCourse(courses: readonly Course[] | undefined, course: Course): Course[] {
  return (courses ?? []).filter((c) => c !== course);
}
