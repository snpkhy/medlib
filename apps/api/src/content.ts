/** Reads and writes study content in D1. The read shapes match the app's static JSON files. */
import type {
  Catalog,
  Course,
  ExamInput,
  LocalText,
  Question,
  QuestionInput,
  QuestionText,
  SubjectInput,
  TopicData,
  TopicInput,
} from "@medlib/shared";

interface SubjectRow {
  id: string;
  name_uk: string;
  name_en: string | null;
}

interface TopicRow {
  subject_id: string;
  id: string;
  num: string | null;
  title_uk: string;
  title_en: string | null;
}

interface QuestionRow {
  subject_id: string;
  topic_id: string;
  n: string;
  q: string;
  options: string;
  explanations: string;
  answer: number;
  en: string | null;
}

interface ExamRow {
  id: string;
  name_uk: string;
  name_en: string | null;
  subjects: string;
}

function local(uk: string, en: string | null): LocalText {
  return en ? { uk, en } : { uk };
}

function toQuestion(row: QuestionRow): Question {
  const en = row.en ? (JSON.parse(row.en) as QuestionText) : null;
  return {
    id: `${row.subject_id}/${row.topic_id}/${row.n}`,
    n: row.n,
    q: row.q,
    o: JSON.parse(row.options) as string[],
    e: JSON.parse(row.explanations) as string[],
    a: row.answer,
    ...(en ? { en } : {}),
  };
}

export async function getCatalog(db: D1Database): Promise<Catalog> {
  const [subjects, topics, questions, exams, lessons, courses] = await db.batch([
    db.prepare("SELECT id, name_uk, name_en FROM subjects ORDER BY position, id"),
    db.prepare(
      "SELECT subject_id, id, num, title_uk, title_en FROM topics ORDER BY subject_id, position, id",
    ),
    db.prepare("SELECT subject_id, topic_id, n FROM questions ORDER BY position, n"),
    db.prepare("SELECT id, name_uk, name_en, subjects FROM exams ORDER BY position, id"),
    db.prepare("SELECT subject_id, topic_id FROM lessons"),
    db.prepare("SELECT subject_id, course FROM subject_courses ORDER BY subject_id, course"),
  ]);
  const coursesOf = new Map<string, Course[]>();
  for (const c of (courses?.results ?? []) as { subject_id: string; course: Course }[]) {
    coursesOf.set(c.subject_id, [...(coursesOf.get(c.subject_id) ?? []), c.course]);
  }
  const withLesson = new Set(
    ((lessons?.results ?? []) as { subject_id: string; topic_id: string }[]).map(
      (l) => `${l.subject_id}/${l.topic_id}`,
    ),
  );

  const ns = new Map<string, string[]>();
  for (const q of (questions?.results ?? []) as Pick<
    QuestionRow,
    "subject_id" | "topic_id" | "n"
  >[]) {
    const key = `${q.subject_id}/${q.topic_id}`;
    const list = ns.get(key) ?? [];
    list.push(q.n);
    ns.set(key, list);
  }
  const topicRows = (topics?.results ?? []) as TopicRow[];

  return {
    subjects: ((subjects?.results ?? []) as SubjectRow[]).map((s) => ({
      id: s.id,
      name: local(s.name_uk, s.name_en),
      // Only subjects on a course carry the list, so the catalog matches the app's files.
      ...(coursesOf.has(s.id) ? { courses: coursesOf.get(s.id) } : {}),
      topics: topicRows
        .filter((t) => t.subject_id === s.id)
        .map((t) => ({
          id: t.id,
          num: t.num,
          title: local(t.title_uk, t.title_en),
          ns: ns.get(`${s.id}/${t.id}`) ?? [],
          // Only topics with a lesson carry the flag, so the catalog matches the app's files.
          ...(withLesson.has(`${s.id}/${t.id}`) ? { lesson: true as const } : {}),
        })),
    })),
    exams: ((exams?.results ?? []) as ExamRow[]).map((e) => ({
      id: e.id,
      name: local(e.name_uk, e.name_en),
      subjects: JSON.parse(e.subjects) as string[],
    })),
  };
}

export async function getTopic(
  db: D1Database,
  subjectId: string,
  topicId: string,
): Promise<TopicData | null> {
  const [topic, questions, lesson] = await db.batch([
    db
      .prepare(
        "SELECT subject_id, id, num, title_uk, title_en FROM topics WHERE subject_id = ? AND id = ?",
      )
      .bind(subjectId, topicId),
    db
      .prepare(
        `SELECT subject_id, topic_id, n, q, options, explanations, answer, en FROM questions
         WHERE subject_id = ? AND topic_id = ? ORDER BY position, n`,
      )
      .bind(subjectId, topicId),
    db
      .prepare("SELECT body_uk, body_en FROM lessons WHERE subject_id = ? AND topic_id = ?")
      .bind(subjectId, topicId),
  ]);
  const lessonRow = (lesson?.results ?? [])[0] as
    | { body_uk: string; body_en: string | null }
    | undefined;
  const row = (topic?.results ?? [])[0] as TopicRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    subjectId: row.subject_id,
    num: row.num,
    title: local(row.title_uk, row.title_en),
    questions: ((questions?.results ?? []) as QuestionRow[]).map(toQuestion),
    ...(lessonRow ? { lesson: local(lessonRow.body_uk, lessonRow.body_en) } : {}),
  };
}

async function exists(db: D1Database, sql: string, ...params: string[]): Promise<boolean> {
  return (
    (await db
      .prepare(sql)
      .bind(...params)
      .first()) !== null
  );
}

export function subjectExists(db: D1Database, subjectId: string): Promise<boolean> {
  return exists(db, "SELECT 1 FROM subjects WHERE id = ?", subjectId);
}

export function topicExists(db: D1Database, subjectId: string, topicId: string): Promise<boolean> {
  return exists(db, "SELECT 1 FROM topics WHERE subject_id = ? AND id = ?", subjectId, topicId);
}

/** Creates or updates a subject. A new one without a position goes last. */
export async function putSubject(
  db: D1Database,
  id: string,
  input: SubjectInput,
  editor: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO subjects (id, name_uk, name_en, position, updated_by)
       VALUES (?1, ?2, ?3, COALESCE(?4, (SELECT COALESCE(MAX(position), -1) + 1 FROM subjects)), ?5)
       ON CONFLICT (id) DO UPDATE SET
         name_uk = excluded.name_uk, name_en = excluded.name_en,
         position = COALESCE(?4, subjects.position),
         updated_at = datetime('now'), updated_by = excluded.updated_by`,
    )
    .bind(id, input.name.uk, input.name.en ?? null, input.position, editor)
    .run();
}

export async function putTopic(
  db: D1Database,
  subjectId: string,
  id: string,
  input: TopicInput,
  editor: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO topics (subject_id, id, num, title_uk, title_en, position, updated_by)
       VALUES (?1, ?2, ?3, ?4, ?5,
         COALESCE(?6, (SELECT COALESCE(MAX(position), -1) + 1 FROM topics WHERE subject_id = ?1)),
         ?7)
       ON CONFLICT (subject_id, id) DO UPDATE SET
         num = excluded.num, title_uk = excluded.title_uk, title_en = excluded.title_en,
         position = COALESCE(?6, topics.position),
         updated_at = datetime('now'), updated_by = excluded.updated_by`,
    )
    .bind(subjectId, id, input.num, input.title.uk, input.title.en ?? null, input.position, editor)
    .run();
}

export async function putQuestion(
  db: D1Database,
  subjectId: string,
  topicId: string,
  n: string,
  input: QuestionInput,
  editor: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO questions
         (subject_id, topic_id, n, position, q, options, explanations, answer, en, updated_by)
       VALUES (?1, ?2, ?3,
         COALESCE(?4, (SELECT COALESCE(MAX(position), -1) + 1 FROM questions
                       WHERE subject_id = ?1 AND topic_id = ?2)),
         ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT (subject_id, topic_id, n) DO UPDATE SET
         position = COALESCE(?4, questions.position),
         q = excluded.q, options = excluded.options, explanations = excluded.explanations,
         answer = excluded.answer, en = excluded.en,
         updated_at = datetime('now'), updated_by = excluded.updated_by`,
    )
    .bind(
      subjectId,
      topicId,
      n,
      input.position,
      input.text.q,
      JSON.stringify(input.text.o),
      JSON.stringify(input.text.e),
      input.a,
      input.en ? JSON.stringify(input.en) : null,
      editor,
    )
    .run();
}

export async function putExam(
  db: D1Database,
  id: string,
  input: ExamInput,
  editor: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO exams (id, name_uk, name_en, subjects, position, updated_by)
       VALUES (?1, ?2, ?3, ?4, COALESCE(?5, (SELECT COALESCE(MAX(position), -1) + 1 FROM exams)), ?6)
       ON CONFLICT (id) DO UPDATE SET
         name_uk = excluded.name_uk, name_en = excluded.name_en, subjects = excluded.subjects,
         position = COALESCE(?5, exams.position),
         updated_at = datetime('now'), updated_by = excluded.updated_by`,
    )
    .bind(
      id,
      input.name.uk,
      input.name.en ?? null,
      JSON.stringify(input.subjects),
      input.position,
      editor,
    )
    .run();
}

/** Creates or replaces the lesson of a topic. */
export async function putLesson(
  db: D1Database,
  subjectId: string,
  topicId: string,
  input: LocalText,
  editor: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO lessons (subject_id, topic_id, body_uk, body_en, updated_by)
       VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (subject_id, topic_id) DO UPDATE SET
         body_uk = excluded.body_uk, body_en = excluded.body_en,
         updated_at = datetime('now'), updated_by = excluded.updated_by`,
    )
    .bind(subjectId, topicId, input.uk, input.en ?? null, editor)
    .run();
}

export async function deleteLesson(
  db: D1Database,
  subjectId: string,
  topicId: string,
): Promise<boolean> {
  const result = await db
    .prepare("DELETE FROM lessons WHERE subject_id = ? AND topic_id = ?")
    .bind(subjectId, topicId)
    .run();
  return result.meta.changes > 0;
}

/** Replaces the courses of a subject and marks the subject as changed by the editor. */
export async function putCourses(
  db: D1Database,
  subjectId: string,
  courses: Course[],
  editor: string,
): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM subject_courses WHERE subject_id = ?").bind(subjectId),
    ...courses.map((course) =>
      db
        .prepare("INSERT INTO subject_courses (subject_id, course) VALUES (?, ?)")
        .bind(subjectId, course),
    ),
    db
      .prepare("UPDATE subjects SET updated_at = datetime('now'), updated_by = ? WHERE id = ?")
      .bind(editor, subjectId),
  ]);
}

/** Deletes rows explicitly, children first, instead of relying on foreign-key cascades. */
export async function deleteSubject(db: D1Database, id: string): Promise<boolean> {
  const results = await db.batch([
    db.prepare("DELETE FROM lessons WHERE subject_id = ?").bind(id),
    db.prepare("DELETE FROM questions WHERE subject_id = ?").bind(id),
    db.prepare("DELETE FROM topics WHERE subject_id = ?").bind(id),
    db.prepare("DELETE FROM subject_courses WHERE subject_id = ?").bind(id),
    db.prepare("DELETE FROM subjects WHERE id = ?").bind(id),
  ]);
  return (results[4]?.meta.changes ?? 0) > 0;
}

export async function deleteTopic(db: D1Database, subjectId: string, id: string): Promise<boolean> {
  const results = await db.batch([
    db.prepare("DELETE FROM lessons WHERE subject_id = ? AND topic_id = ?").bind(subjectId, id),
    db.prepare("DELETE FROM questions WHERE subject_id = ? AND topic_id = ?").bind(subjectId, id),
    db.prepare("DELETE FROM topics WHERE subject_id = ? AND id = ?").bind(subjectId, id),
  ]);
  return (results[2]?.meta.changes ?? 0) > 0;
}

export async function deleteQuestion(
  db: D1Database,
  subjectId: string,
  topicId: string,
  n: string,
): Promise<boolean> {
  const result = await db
    .prepare("DELETE FROM questions WHERE subject_id = ? AND topic_id = ? AND n = ?")
    .bind(subjectId, topicId, n)
    .run();
  return result.meta.changes > 0;
}

export async function deleteExam(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM exams WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}
