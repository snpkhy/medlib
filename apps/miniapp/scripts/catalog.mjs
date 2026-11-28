/**
 * The subjects and exams shown in the app, and the catalog file built from them.
 *
 * After editing SUBJECTS or EXAMS, run:
 *   node scripts/catalog.mjs
 *
 * A subject without imported questions stays in the catalog with no topics, and an exam
 * whose subjects have no questions stays too; the app shows both as "coming soon".
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Subjects in the order the app shows them. */
export const SUBJECTS = [
  { id: "anatomy", uk: "Анатомія", en: "Anatomy" },
  { id: "chemistry", uk: "Хімія", en: "Chemistry" },
  { id: "biology", uk: "Біологія", en: "Biology" },
  { id: "english", uk: "Англійська мова", en: "English" },
  { id: "histology", uk: "Гістологія", en: "Histology" },
  { id: "latin", uk: "Латинська мова", en: "Latin" },
  { id: "physics", uk: "Фізика", en: "Physics" },
];

/**
 * Mock exams on the КРОК / STEP tab. Each one draws random questions from its subjects.
 * STEP 2 covers clinical subjects, and none of them is in SUBJECTS yet.
 */
export const EXAMS = [
  {
    id: "step1",
    uk: "КРОК 1",
    en: "STEP 1",
    subjects: ["anatomy", "chemistry", "biology", "histology", "physics"],
  },
  { id: "step2", uk: "КРОК 2", en: "STEP 2", subjects: [] },
];

export const dataDir = path.join(import.meta.dirname, "..", "public", "data");

/**
 * Rewrites public/data/index.json from SUBJECTS, keeping the topics already imported.
 * Pass `update` to replace the topics of one subject.
 */
export function syncCatalog(update) {
  if (update && !SUBJECTS.some((s) => s.id === update.subjectId)) {
    throw new Error(`Unknown subject "${update.subjectId}": add it to SUBJECTS in catalog.mjs`);
  }
  for (const e of EXAMS) {
    const unknown = e.subjects.filter((id) => !SUBJECTS.some((s) => s.id === id));
    if (unknown.length > 0) {
      throw new Error(`Exam "${e.id}" lists unknown subjects: ${unknown.join(", ")}`);
    }
  }
  const indexPath = path.join(dataDir, "index.json");
  let previous = [];
  try {
    previous = JSON.parse(readFileSync(indexPath, "utf8")).subjects;
  } catch {}
  const orphans = previous.filter(
    (p) => p.topics.length > 0 && !SUBJECTS.some((s) => s.id === p.id),
  );
  if (orphans.length > 0) {
    throw new Error(
      `Subjects with imported questions are missing from SUBJECTS: ${orphans.map((p) => p.id).join(", ")}`,
    );
  }
  const subjects = SUBJECTS.map((s) => ({
    id: s.id,
    name: { uk: s.uk, en: s.en },
    topics:
      update?.subjectId === s.id
        ? update.topics
        : (previous.find((p) => p.id === s.id)?.topics ?? []),
  }));
  const exams = EXAMS.map((e) => ({
    id: e.id,
    name: { uk: e.uk, en: e.en },
    subjects: e.subjects,
  }));
  writeFileSync(indexPath, JSON.stringify({ subjects, exams }));
  return { subjects, exams };
}

if (import.meta.main) {
  const { subjects, exams } = syncCatalog();
  const count = (s) => s.topics.reduce((sum, t) => sum + t.ns.length, 0);
  for (const s of subjects) {
    console.log(`${s.id}: ${s.topics.length} topics, ${count(s)} questions`);
  }
  for (const e of exams) {
    const pool = subjects.filter((s) => e.subjects.includes(s.id));
    console.log(`${e.id}: ${pool.reduce((sum, s) => sum + count(s), 0)} questions`);
  }
}
