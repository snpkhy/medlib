/** Saved study progress of Telegram users in D1, one row per user. */
import type { Parsed } from "@medlib/shared";

/**
 * A state with an answer to each of 10 000 questions is about 1 MB of JSON; D1 rows hold 2 MB.
 * A bigger body is a mistake or abuse.
 */
export const MAX_PROGRESS_BYTES = 1024 * 1024;

/** Top-level fields beyond this are not a progress state. */
const MAX_FIELDS = 32;

const THEMES = new Set(["auto", "light", "dark"]);
const LANGS = new Set(["uk", "en"]);

/** The app's saved State. Only its outline is checked here; the app parses the rest. */
export type ProgressState = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Checks the outline of the app's State (`apps/miniapp/src/lib/progress.ts`): version, answers,
 * days, session, theme, language, exams and read lessons. Fields the app adds later pass through.
 */
export function parseProgress(body: unknown): Parsed<ProgressState> {
  const fail = (error: string): Parsed<ProgressState> => ({ ok: false, error });
  if (!isRecord(body)) return fail("progress must be an object");
  if (Object.keys(body).length > MAX_FIELDS) return fail("progress has too many fields");
  const { v, q, days, session, theme, lang, exams, read } = body;
  if (!(typeof v === "number" && Number.isSafeInteger(v) && v >= 1)) {
    return fail("v must be a version number");
  }
  if (!isRecord(q)) return fail("q must be an object");
  if (!isRecord(days)) return fail("days must be an object");
  if (session !== null && !isRecord(session)) return fail("session must be an object or null");
  if (typeof theme !== "string" || !THEMES.has(theme)) return fail("unknown theme");
  if (lang !== null && (typeof lang !== "string" || !LANGS.has(lang))) {
    return fail("unknown language");
  }
  if (!Array.isArray(exams)) return fail("exams must be a list");
  if (!(Array.isArray(read) && read.every((item) => typeof item === "string"))) {
    return fail("read must be a list of strings");
  }
  return { ok: true, value: body };
}

export interface SavedProgress {
  state: ProgressState | null;
  /** When it was last saved, ISO 8601 in UTC; null when nothing is saved. */
  updatedAt: string | null;
  /** When it was last reset, ISO 8601 in UTC; null when it never was. */
  resetAt: string | null;
}

export async function getProgress(db: D1Database, userId: number): Promise<SavedProgress> {
  const row = await db
    .prepare("SELECT state, updated_at, reset_at FROM progress WHERE user_id = ?")
    .bind(userId)
    .first<{ state: string; updated_at: string; reset_at: string | null }>();
  if (!row) return { state: null, updatedAt: null, resetAt: null };
  const state = JSON.parse(row.state) as ProgressState | null;
  return { state, updatedAt: state ? row.updated_at : null, resetAt: row.reset_at };
}

/** Replaces the user's saved state; answers the time it was saved. */
export async function putProgress(
  db: D1Database,
  userId: number,
  state: ProgressState,
  now: number,
): Promise<string> {
  const updatedAt = new Date(now * 1000).toISOString();
  await db
    .prepare(
      `INSERT INTO progress (user_id, state, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
    )
    .bind(userId, JSON.stringify(state), updatedAt)
    .run();
  return updatedAt;
}

/**
 * The body of a reset: `resetAt` is when the user reset, in ms since the epoch. The app may send
 * it long after, from offline, and answers given in between must stay.
 */
export function parseReset(body: unknown): Parsed<{ resetAt: number }> {
  if (!isRecord(body)) return { ok: false, error: "reset must be an object" };
  const { resetAt } = body;
  if (!(typeof resetAt === "number" && Number.isSafeInteger(resetAt) && resetAt >= 0)) {
    return { ok: false, error: "resetAt must be a time in ms" };
  }
  return { ok: true, value: { resetAt } };
}

/**
 * Clears the user's saved state and remembers when it was reset: at `at` (ms) as the app says,
 * but never later than now; answers that time.
 */
export async function resetProgress(
  db: D1Database,
  userId: number,
  now: number,
  at = now * 1000,
): Promise<string> {
  const resetAt = new Date(Math.min(at, now * 1000)).toISOString();
  await db
    .prepare(
      `INSERT INTO progress (user_id, state, updated_at, reset_at) VALUES (?, 'null', ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         state = excluded.state, updated_at = excluded.updated_at, reset_at = excluded.reset_at`,
    )
    .bind(userId, resetAt, resetAt)
    .run();
  return resetAt;
}
