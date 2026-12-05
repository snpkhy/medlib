/**
 * Seeds the content database from the study app's static files (apps/miniapp/public/data):
 * subjects, topics, questions and exams. Rows that already exist are updated, nothing is deleted.
 *
 * Usage (through package.json):
 *   pnpm --filter @medlib/api db:seed:local     local database
 *   pnpm --filter @medlib/api db:seed:dev       remote dev database (a person runs this)
 *
 * Writes .wrangler/seed.sql, which `wrangler d1 execute --file` then applies.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const defaultDataDir = path.join(
  import.meta.dirname,
  "..",
  "..",
  "miniapp",
  "public",
  "data",
);

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** Upsert statements with bound parameters, in an order that respects foreign keys. */
export function seedStatements(dataDir = defaultDataDir) {
  const { subjects, exams } = readJson(path.join(dataDir, "index.json"));
  const out = [];
  subjects.forEach((s, si) => {
    out.push({
      sql: `INSERT INTO subjects (id, name_uk, name_en, position, updated_by) VALUES (?, ?, ?, ?, 'seed')
ON CONFLICT (id) DO UPDATE SET name_uk = excluded.name_uk, name_en = excluded.name_en, position = excluded.position`,
      params: [s.id, s.name.uk, s.name.en ?? null, si],
    });
    s.topics.forEach((t, ti) => {
      out.push({
        sql: `INSERT INTO topics (subject_id, id, num, title_uk, title_en, position, updated_by) VALUES (?, ?, ?, ?, ?, ?, 'seed')
ON CONFLICT (subject_id, id) DO UPDATE SET num = excluded.num, title_uk = excluded.title_uk, title_en = excluded.title_en, position = excluded.position`,
        params: [s.id, t.id, t.num, t.title.uk, t.title.en ?? null, ti],
      });
      const topic = readJson(path.join(dataDir, s.id, `${t.id}.json`));
      topic.questions.forEach((q, qi) => {
        out.push({
          sql: `INSERT INTO questions (subject_id, topic_id, n, position, q, options, explanations, answer, en, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed')
ON CONFLICT (subject_id, topic_id, n) DO UPDATE SET position = excluded.position, q = excluded.q, options = excluded.options, explanations = excluded.explanations, answer = excluded.answer, en = excluded.en`,
          params: [
            s.id,
            t.id,
            q.n,
            qi,
            q.q,
            JSON.stringify(q.o),
            JSON.stringify(q.e),
            q.a,
            q.en ? JSON.stringify(q.en) : null,
          ],
        });
      });
    });
  });
  exams.forEach((e, ei) => {
    out.push({
      sql: `INSERT INTO exams (id, name_uk, name_en, subjects, position, updated_by) VALUES (?, ?, ?, ?, ?, 'seed')
ON CONFLICT (id) DO UPDATE SET name_uk = excluded.name_uk, name_en = excluded.name_en, subjects = excluded.subjects, position = excluded.position`,
      params: [e.id, e.name.uk, e.name.en ?? null, JSON.stringify(e.subjects), ei],
    });
  });
  return out;
}

function literal(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** Renders statements as a SQL file, replacing each ? with its quoted value. */
export function toSql(statements) {
  return statements
    .map(({ sql, params }) => {
      let i = 0;
      return `${sql.replace(/\?/g, () => literal(params[i++]))};`;
    })
    .join("\n");
}

if (import.meta.main) {
  const statements = seedStatements();
  const dir = path.join(import.meta.dirname, "..", ".wrangler");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "seed.sql");
  writeFileSync(file, `${toSql(statements)}\n`);
  console.log(`Wrote ${statements.length} statements to ${path.relative(process.cwd(), file)}`);
}
