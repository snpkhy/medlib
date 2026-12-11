/** Entries of the admin's "Logs" page, as `GET /v1/admin/logs` returns them. */
export const LOG_LEVELS = ["info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogAction = "created" | "updated" | "deleted";

/** Fields of subjects, topics, questions, exams and users that a log entry can name. */
export const LOG_FIELDS = [
  "nameUk",
  "nameEn",
  "num",
  "titleUk",
  "titleEn",
  "q",
  "options",
  "explanations",
  "answer",
  "en",
  "subjects",
  "position",
  "role",
  "lessonUk",
  "lessonEn",
] as const;
export type LogField = (typeof LOG_FIELDS)[number];

/** One changed field; `from` and `to` are there only when both values are short. */
export interface LogChange {
  field: LogField;
  from?: string | null;
  to?: string | null;
}

export interface LogEntry {
  id: number;
  /** UTC time, "YYYY-MM-DD HH:MM:SS". */
  at: string;
  level: LogLevel;
  actor: string | null;
  method: string;
  /** Path below /v1/, e.g. "admin/questions/anatomy/topic1/1.1". */
  target: string;
  status: number;
  message: string | null;
  /** Ties the entry to the request: Cloudflare's ray id, or a random id locally. */
  requestId: string | null;
  durationMs: number | null;
  /** For a change that went through. */
  action: LogAction | null;
  /** For an update: the fields that changed. Empty when it was saved without changes. */
  changes: LogChange[] | null;
  /**
   * The id of the API key the request came with; null for a Cloudflare Access sign-in. The API
   * always sends it; optional only so that entries built before keys existed still type-check.
   */
  viaKey?: string | null;
  /** For a server failure: the error and where it was thrown. */
  details: string | null;
}

export interface LogPage {
  entries: LogEntry[];
  /** Pass as `before` to get the next, older page; null when there is none. */
  next: number | null;
}

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === "string" && (LOG_LEVELS as readonly string[]).includes(value);
}
