/** The admin's log in D1: what changed, what was refused and why, and what failed. */
import type { LogAction, LogChange, LogEntry, LogLevel, LogPage } from "@medlib/shared";

export const PAGE_SIZE = 50;
const MAX_MESSAGE = 500;
const MAX_TARGET = 300;
const MAX_DETAILS = 4000;

export interface NewEntry {
  level: LogLevel;
  actor: string | null;
  method: string;
  target: string;
  status: number;
  message: string | null;
  requestId?: string | null;
  durationMs?: number | null;
  action?: LogAction | null;
  changes?: LogChange[] | null;
  details?: string | null;
  /** The API key the request came with; null for a Cloudflare Access sign-in. */
  viaKey?: string | null;
}

/**
 * Writes an entry to D1 and to the Worker's own log (Workers Logs, `wrangler tail`), and drops
 * entries older than 30 days. Never throws: a broken log must not break the request it describes.
 */
export async function writeLog(db: D1Database, entry: NewEntry): Promise<void> {
  const line = JSON.stringify({ log: "medlib-api", ...entry });
  if (entry.level === "error") console.error(line);
  else if (entry.level === "warn") console.warn(line);
  else console.log(line);
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO logs
             (level, actor, method, target, status, message,
              request_id, duration_ms, action, changes, details, via_key)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
        )
        .bind(
          entry.level,
          entry.actor,
          entry.method,
          entry.target.slice(0, MAX_TARGET),
          entry.status,
          entry.message?.slice(0, MAX_MESSAGE) ?? null,
          entry.requestId ?? null,
          entry.durationMs ?? null,
          entry.action ?? null,
          entry.changes ? JSON.stringify(entry.changes) : null,
          entry.details?.slice(0, MAX_DETAILS) ?? null,
          entry.viaKey ?? null,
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
  request_id: string | null;
  duration_ms: number | null;
  action: LogAction | null;
  changes: string | null;
  details: string | null;
  via_key: string | null;
}

function parseChanges(text: string | null): LogChange[] | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? (value as LogChange[]) : null;
  } catch {
    return null;
  }
}

/** Newest first, one page at a time; `before` is the id the previous page ended at. */
export async function listLogs(
  db: D1Database,
  options: { level: LogLevel | null; before: number | null },
): Promise<LogPage> {
  const { results } = await db
    .prepare(
      `SELECT id, at, level, actor, method, target, status, message,
              request_id, duration_ms, action, changes, details, via_key
       FROM logs
       WHERE (?1 IS NULL OR level = ?1) AND (?2 IS NULL OR id < ?2)
       ORDER BY id DESC LIMIT ?3`,
    )
    .bind(options.level, options.before, PAGE_SIZE + 1)
    .all<LogRow>();
  const entries: LogEntry[] = results.slice(0, PAGE_SIZE).map((r) => ({
    id: r.id,
    at: r.at,
    level: r.level,
    actor: r.actor,
    method: r.method,
    target: r.target,
    status: r.status,
    message: r.message,
    requestId: r.request_id,
    durationMs: r.duration_ms,
    action: r.action,
    changes: parseChanges(r.changes),
    details: r.details,
    viaKey: r.via_key,
  }));
  const last = entries.at(-1);
  return { entries, next: results.length > PAGE_SIZE && last ? last.id : null };
}
