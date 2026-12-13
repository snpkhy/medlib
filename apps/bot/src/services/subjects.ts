import type { SubjectRef } from "../lib/hashtags";

export async function listSubjects(db: D1Database): Promise<SubjectRef[]> {
  const { results } = await db
    .prepare("SELECT id, slug, aliases FROM subjects ORDER BY sort_order")
    .all<{ id: number; slug: string; aliases: string }>();
  return results.map(({ id, slug, aliases }) => ({ id, slug, aliases: parseAliases(aliases) }));
}

/** One malformed row must not stop the indexing of every post. */
function parseAliases(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch (error) {
    console.error("malformed subject aliases", error);
    return [];
  }
}
