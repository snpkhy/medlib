import type { Catalog } from "@medlib/shared";

export interface CatalogStats {
  subjects: number;
  topics: number;
  questions: number;
  exams: number;
}

/** Totals for the overview at the top of the content page. */
export function catalogStats(catalog: Catalog): CatalogStats {
  let topics = 0;
  let questions = 0;
  for (const subject of catalog.subjects) {
    topics += subject.topics.length;
    for (const topic of subject.topics) questions += topic.ns.length;
  }
  return { subjects: catalog.subjects.length, topics, questions, exams: catalog.exams.length };
}

/** The letter shown in a user's avatar: the first letter of the address, upper case. */
export function initialOf(email: string): string {
  return (email.trim()[0] ?? "?").toUpperCase();
}
