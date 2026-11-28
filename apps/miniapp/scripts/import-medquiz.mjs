/**
 * Imports questions from a MedQuiz single-file build (index.html with `const DATA = [...]`)
 * into static JSON files served by the mini app.
 *
 * Usage:
 *   node scripts/import-medquiz.mjs <path-to-index.html> [subjectId]
 *
 * The subject must be listed in scripts/catalog.mjs, which also holds its name.
 *
 * Output:
 *   public/data/index.json                 catalog: subjects → topics → question numbers
 *   public/data/<subjectId>/<topicId>.json questions of one topic (Ukrainian, plus English
 *                                          where the source has a translation)
 *
 * The source is treated as data: the DATA line is parsed with JSON.parse, nothing is evaluated.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dataDir, SUBJECTS, syncCatalog } from "./catalog.mjs";

const [src, subjectId = "anatomy"] = process.argv.slice(2);
if (!src) {
  console.error("Usage: node scripts/import-medquiz.mjs <index.html> [subjectId]");
  process.exit(1);
}
const subject = SUBJECTS.find((s) => s.id === subjectId);
if (!subject) {
  console.error(`Unknown subject "${subjectId}": add it to SUBJECTS in scripts/catalog.mjs first`);
  process.exit(1);
}

const PREFIX = "const DATA = ";
const line = readFileSync(src, "utf8")
  .split("\n")
  .find((l) => l.startsWith(PREFIX));
if (!line) throw new Error(`No "${PREFIX}" line in ${src}`);
const topics = JSON.parse(line.slice(PREFIX.length).trim().replace(/;$/, ""));

const clean = (s) => String(s).replace(/\s+/g, " ").trim();
const subjectDir = path.join(dataDir, subjectId);
rmSync(subjectDir, { recursive: true, force: true });
mkdirSync(subjectDir, { recursive: true });

const topicMetas = [];
let total = 0;
let translated = 0;
for (const t of topics) {
  if (!/^[a-z0-9]+$/i.test(t.id)) throw new Error(`Unsafe topic id: ${t.id}`);
  const split = (raw) => {
    const m = /^(\d+)\.\s*(.+)$/.exec(clean(raw));
    return m ? { num: m[1], text: m[2] } : { num: null, text: clean(raw) };
  };
  const { num, text: titleUk } = split(t.title);
  const title = { uk: titleUk };
  if (t.tr?.en) title.en = split(t.tr.en).text;

  const seen = new Set();
  const questions = t.questions.map((q) => {
    const n = clean(q.n);
    if (!/^[\w.-]+$/.test(n)) throw new Error(`Unsafe question number in ${t.id}: ${n}`);
    if (seen.has(n)) throw new Error(`Duplicate question number in ${t.id}: ${n}`);
    seen.add(n);
    const a = q.a[0];
    if (q.a.length !== 1 || !(a >= 0 && a < q.o.length) || q.o.length !== q.e.length) {
      throw new Error(`Malformed question ${t.id} ${n}`);
    }
    const out = {
      id: `${subjectId}/${t.id}/${n}`,
      n,
      q: clean(q.q),
      o: q.o.map(clean),
      a,
      e: q.e.map(clean),
    };
    const en = q.tr?.en;
    if (en && en.o?.length === q.o.length && en.e?.length === q.e.length) {
      out.en = { q: clean(en.q), o: en.o.map(clean), e: en.e.map(clean) };
      translated++;
    }
    return out;
  });

  writeFileSync(
    path.join(subjectDir, `${t.id}.json`),
    JSON.stringify({ id: t.id, subjectId, num, title, questions }),
  );
  topicMetas.push({ id: t.id, num, title, ns: questions.map((q) => q.n) });
  total += questions.length;
}

syncCatalog({ subjectId, topics: topicMetas });

console.log(
  `${subject.uk}: ${topicMetas.length} topics, ${total} questions (${translated} with English) → ${subjectDir}`,
);
