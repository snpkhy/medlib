/**
 * What a save changed, for the log: the fields of a row before the save, the fields the save
 * writes, and the difference between them.
 */
import type {
  Course,
  ExamInput,
  LocalText,
  LogChange,
  LogField,
  QuestionInput,
  Role,
  SubjectInput,
  TopicInput,
} from "@medlib/shared";

export type Fields = Partial<Record<LogField, string | null>>;

/** Values longer than this are named in the log but not copied into it. */
const SHORT = 80;
/** Fields whose values are JSON or long text: only their name goes into the log. */
const NAME_ONLY = new Set<LogField>([
  "q",
  "options",
  "explanations",
  "en",
  "subjects",
  "lessonUk",
  "lessonEn",
]);

const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

async function row(db: D1Database, sql: string, ...binds: string[]): Promise<Fields | null> {
  const found = await db
    .prepare(sql)
    .bind(...binds)
    .first<Record<string, unknown>>();
  if (!found) return null;
  const fields: Fields = {};
  for (const [key, value] of Object.entries(found)) fields[key as LogField] = text(value);
  return fields;
}

/** Courses in the log: "1,2", or null for none. */
const coursesField = (courses: readonly number[]): Fields => ({
  courses: courses.length > 0 ? courses.join(",") : null,
});

export const before = {
  subject: (db: D1Database, id: string) =>
    row(db, "SELECT name_uk AS nameUk, name_en AS nameEn, position FROM subjects WHERE id = ?", id),
  topic: (db: D1Database, subjectId: string, id: string) =>
    row(
      db,
      `SELECT num, title_uk AS titleUk, title_en AS titleEn, position
       FROM topics WHERE subject_id = ? AND id = ?`,
      subjectId,
      id,
    ),
  question: (db: D1Database, subjectId: string, topicId: string, n: string) =>
    row(
      db,
      `SELECT q, options, explanations, answer, en, position
       FROM questions WHERE subject_id = ? AND topic_id = ? AND n = ?`,
      subjectId,
      topicId,
      n,
    ),
  exam: (db: D1Database, id: string) =>
    row(
      db,
      "SELECT name_uk AS nameUk, name_en AS nameEn, subjects, position FROM exams WHERE id = ?",
      id,
    ),
  /** Never null: the courses of an existing subject, which the route checks first. */
  courses: async (db: D1Database, subjectId: string): Promise<Fields> => {
    const { results } = await db
      .prepare("SELECT course FROM subject_courses WHERE subject_id = ? ORDER BY course")
      .bind(subjectId)
      .all<{ course: number }>();
    return coursesField(results.map((r) => r.course));
  },
  user: (db: D1Database, email: string) => row(db, "SELECT role FROM users WHERE email = ?", email),
  lesson: (db: D1Database, subjectId: string, topicId: string) =>
    row(
      db,
      `SELECT body_uk AS lessonUk, body_en AS lessonEn
       FROM lessons WHERE subject_id = ? AND topic_id = ?`,
      subjectId,
      topicId,
    ),
};

/** A position left out of the input keeps the old one, so it is not part of the change. */
const withPosition = (fields: Fields, position: number | null): Fields =>
  position === null ? fields : { ...fields, position: String(position) };

export const after = {
  subject: (input: SubjectInput): Fields =>
    withPosition({ nameUk: input.name.uk, nameEn: input.name.en ?? null }, input.position),
  topic: (input: TopicInput): Fields =>
    withPosition(
      { num: input.num, titleUk: input.title.uk, titleEn: input.title.en ?? null },
      input.position,
    ),
  question: (input: QuestionInput): Fields =>
    withPosition(
      {
        q: input.text.q,
        options: JSON.stringify(input.text.o),
        explanations: JSON.stringify(input.text.e),
        answer: String(input.a),
        en: input.en ? JSON.stringify(input.en) : null,
      },
      input.position,
    ),
  exam: (input: ExamInput): Fields =>
    withPosition(
      {
        nameUk: input.name.uk,
        nameEn: input.name.en ?? null,
        subjects: JSON.stringify(input.subjects),
      },
      input.position,
    ),
  user: (role: Role): Fields => ({ role }),
  lesson: (input: LocalText): Fields => ({ lessonUk: input.uk, lessonEn: input.en ?? null }),
  courses: (courses: Course[]): Fields => coursesField(courses),
};

/** The fields that differ, with both values when they are short enough to read in the log. */
export function diff(old: Fields, next: Fields): LogChange[] {
  const changes: LogChange[] = [];
  for (const [key, to = null] of Object.entries(next) as [LogField, string | null][]) {
    const from = old[key] ?? null;
    if (from === to) continue;
    const short = !NAME_ONLY.has(key) && (from?.length ?? 0) <= SHORT && (to?.length ?? 0) <= SHORT;
    changes.push(short ? { field: key, from, to } : { field: key });
  }
  return changes;
}
