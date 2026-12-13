import type { CatalogCourse, CatalogType } from "../lib/callback";
import { MATERIAL_TYPES } from "../lib/hashtags";
import type { CatalogItem, CatalogPage } from "../lib/keyboards";

export const PAGE_SIZE = 8;

/** Visible materials of course `?1` (`IS` so that NULL matches «Без курсу»). */
const VISIBLE = "m.is_hidden = 0 AND m.is_deleted = 0 AND m.course IS ?1";

/** Subjects that have visible materials of the course, in their usual order. */
export async function courseSubjects(
  db: D1Database,
  course: CatalogCourse,
): Promise<{ id: number; name: string }[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.name FROM subjects s
       WHERE EXISTS (SELECT 1 FROM materials m WHERE m.subject_id = s.id AND ${VISIBLE})
       ORDER BY s.sort_order, s.name`,
    )
    .bind(course)
    .all<{ id: number; name: string }>();
  return results;
}

/** Types that have visible materials of the subject in the course; no type comes last. */
export async function subjectTypes(
  db: D1Database,
  course: CatalogCourse,
  subjectId: number,
): Promise<CatalogType[]> {
  const { results } = await db
    .prepare(`SELECT DISTINCT m.type FROM materials m WHERE ${VISIBLE} AND m.subject_id = ?2`)
    .bind(course, subjectId)
    .all<{ type: string | null }>();
  const found = new Set(results.map((r) => r.type));
  return [...MATERIAL_TYPES.filter((t) => found.has(t)), ...(found.has(null) ? [null] : [])];
}

export async function subjectName(db: D1Database, id: number): Promise<string | null> {
  const row = await db
    .prepare("SELECT name FROM subjects WHERE id = ?")
    .bind(id)
    .first<{ name: string }>();
  return row?.name ?? null;
}

/**
 * Page `page` of the materials, newest post first; a page past the end becomes the last one.
 * An album is one item, named after and ordered by its first post.
 */
export async function materialsPage(
  db: D1Database,
  at: { course: CatalogCourse; subjectId: number; type: CatalogType },
  page: number,
): Promise<CatalogPage> {
  const filter = `${VISIBLE} AND m.subject_id = ?2 AND m.type IS ?3`;
  const total = await db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(m.media_group_id, 'id:' || m.id)) AS n
       FROM materials m WHERE ${filter}`,
    )
    .bind(at.course, at.subjectId, at.type)
    .first<{ n: number }>();
  const pages = Math.max(1, Math.ceil((total?.n ?? 0) / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  // SQLite takes the bare columns from the row that MIN(message_id) picked.
  const { results } = await db
    .prepare(
      `SELECT m.id, m.title, m.type, MIN(m.message_id) AS first FROM materials m
       WHERE ${filter}
       GROUP BY COALESCE(m.media_group_id, 'id:' || m.id)
       ORDER BY first DESC LIMIT ?4 OFFSET ?5`,
    )
    .bind(at.course, at.subjectId, at.type, PAGE_SIZE, current * PAGE_SIZE)
    .all<CatalogItem & { first: number }>();
  return {
    page: current,
    pages,
    items: results.map(({ id, title, type }) => ({ id, title, type })),
  };
}
