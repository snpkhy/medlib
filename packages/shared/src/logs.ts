/** Entries of the admin's "Logs" page, as `GET /v1/admin/logs` returns them. */
export const LOG_LEVELS = ["info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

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
}

export interface LogPage {
  entries: LogEntry[];
  /** Pass as `before` to get the next, older page; null when there is none. */
  next: number | null;
}

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === "string" && (LOG_LEVELS as readonly string[]).includes(value);
}
