/** The admin's log in D1: what changed, what was refused and why, and what failed. */
import type { LogEntry, LogLevel, LogPage } from "@medlib/shared";

export const PAGE_SIZE = 50;
const MAX_MESSAGE = 500;
const MAX_TARGET = 300;

export interface NewEntry {
  level: LogLevel;
  actor: string | null;
  method: string;
  target: string;
  status: number;
  message: string | null;
}

/**
 * Writes an entry and drops entries older than 30 days. Never throws: a broken log must not
 * break the request it describes.
 */
export async function writeLog(db: D1Database, entry: NewEntry): Promise<void> {
  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO logs (level, actor, method, target, status, message) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .bind(
          entry.level,
          entry.actor,
          entry.method,
          entry.target.slice(0, MAX_TARGET),
          entry.status,
          entry.message?.slice(0, MAX_MESSAGE) ?? null,
        ),
      db.prepare("DELETE FROM logs WHERE at < datetime('now', '-30 days')"),
    ]);
  } catch (err) {
    console.error("could not write a log entry", err instanceof Error ? err.message : err);
  }
}

interface LogRow {
  id: number;
  at: string;
  level: LogLevel;
  actor: string | null;
  method: string;
  target: string;
  status: number;
  message: string | null;
}

/** Newest first, one page at a time; `before` is the id the previous page ended at. */
export async function listLogs(
  db: D1Database,
  options: { level: LogLevel | null; before: number | null },
): Promise<LogPage> {
  const { results } = await db
    .prepare(
      `SELECT id, at, level, actor, method, target, status, message FROM logs
       WHERE (?1 IS NULL OR level = ?1) AND (?2 IS NULL OR id < ?2)
       ORDER BY id DESC LIMIT ?3`,
    )
    .bind(options.level, options.before, PAGE_SIZE + 1)
    .all<LogRow>();
  const entries: LogEntry[] = results.slice(0, PAGE_SIZE);
  const last = entries.at(-1);
  return { entries, next: results.length > PAGE_SIZE && last ? last.id : null };
}
