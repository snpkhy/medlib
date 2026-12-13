import type { SubjectRef } from "../lib/hashtags";

export async function listSubjects(db: D1Database): Promise<SubjectRef[]> {
  const { results } = await db
    .prepare("SELECT id, slug, aliases FROM subjects ORDER BY sort_order")
    .all<{ id: number; slug: string; aliases: string }>();
  return results.map(({ id, slug, aliases }) => {
    const parsed: unknown = JSON.parse(aliases);
    return { id, slug, aliases: Array.isArray(parsed) ? parsed.map(String) : [] };
  });
}
