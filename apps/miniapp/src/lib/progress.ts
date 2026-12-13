/**
 * Pure progress logic: answer history, spaced repetition, daily stats, sessions.
 * No DOM or storage access here, so everything is unit-testable.
 */
import { COURSES } from "@medlib/shared";
import type { Course, Lang, LocalText } from "./types";

export interface QStat {
  /** Times answered correctly / wrongly. */
  c: number;
  w: number;
  /** Was the last answer correct? */
  ok: boolean;
  /** Spaced-repetition box, 0..MAX_BOX. */
  box: number;
  /** When the question should come back (ms epoch). */
  due: number;
  /** Last answered at (ms epoch). */
  at: number;
}

export interface DayStat {
  /** Answers given. */
  n: number;
  /** Correct answers. */
  ok: number;
  /** Time spent answering, ms. */
  ms: number;
}

export type SessionMode = "topic" | "random" | "mistakes" | "review" | "exam";

export interface Session {
  id: string;
  mode: SessionMode;
  title: LocalText;
  qids: string[];
  /** Index of the current question; equals qids.length when finished. */
  index: number;
  /** Per question: 1 correct, 0 wrong, null not answered yet. */
  results: (0 | 1 | null)[];
  startedAt: number;
  ms: number;
  /** Exam sessions: answers are not revealed until the end, and time is limited. */
  exam?: { durationMs: number; id?: string };
}

/** A finished mock exam. */
export interface ExamResult {
  /** Which exam it was; results saved before there were several exams have none. */
  exam?: string;
  at: number;
  total: number;
  correct: number;
  ms: number;
}

export type Theme = "auto" | "light" | "dark";

export interface State {
  v: 1;
  q: Record<string, QStat>;
  days: Record<string, DayStat>;
  session: Session | null;
  theme: Theme;
  /** null = not chosen yet, use the default. */
  lang: Lang | null;
  /** When theme or language were last chosen (ms epoch); missing = never dated. */
  prefsAt?: number;
  /** The student's course; missing = not asked yet, null = no course. */
  course?: Course | null;
  /** When the course was chosen (ms epoch); missing = never dated (skipped). */
  courseAt?: number;
  /**
   * The latest reset applied to this progress (ms epoch): when the user made it, at most the
   * server's time when it arrived; missing = none.
   */
  resetAt?: number;
  /** Latest mock exams, newest first. */
  exams: ExamResult[];
  /** Topics whose lesson was read, as "<subjectId>/<topicId>". */
  read: string[];
}

export const DAY_MS = 86_400_000;
/** Days until a question returns, by box. Box 0 = answered wrong. */
export const INTERVAL_DAYS = [0, 1, 3, 7, 16, 35] as const;
export const MAX_BOX = INTERVAL_DAYS.length - 1;
export const SESSION_LIMIT = 30;
export const EXAM_SIZES = [30, 75, 150] as const;
/** KROK-style pace: one minute per question. */
export const EXAM_MS_PER_QUESTION = 60_000;
export const EXAM_HISTORY = 10;

export function emptyState(): State {
  return { v: 1, q: {}, days: {}, session: null, theme: "auto", lang: null, exams: [], read: [] };
}

/** Local calendar day, e.g. "2026-11-28". */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Dates the choice, so that the later one wins when two devices are merged. */
export function setPrefs(
  state: State,
  prefs: Partial<Pick<State, "theme" | "lang">>,
  now: number,
): State {
  const next = { ...state, ...prefs };
  if (next.theme === state.theme && next.lang === state.lang) return state;
  return { ...next, prefsAt: now };
}

/** Dated apart from theme and language, so that changing those cannot bring an old course back. */
export function chooseCourse(state: State, course: Course | null, now: number): State {
  return state.course === course ? state : { ...state, course, courseAt: now };
}

/** Skipping the first-run question is not dated: a course chosen on another device wins. */
export function skipCourse(state: State): State {
  return state.course === undefined ? { ...state, course: null } : state;
}

/** Forgets answers, tests and read lessons; theme, language and course stay. */
export function resetProgress({ theme, lang, prefsAt, course, courseAt }: State): State {
  return {
    ...emptyState(),
    theme,
    lang,
    ...(prefsAt ? { prefsAt } : {}),
    ...(course !== undefined ? { course } : {}),
    ...(courseAt ? { courseAt } : {}),
  };
}

export function recordAnswer(
  state: State,
  id: string,
  correct: boolean,
  now: number,
  elapsedMs = 0,
): State {
  const prev = state.q[id];
  const box = correct ? Math.min((prev?.box ?? 0) + 1, MAX_BOX) : 0;
  const stat: QStat = {
    c: (prev?.c ?? 0) + (correct ? 1 : 0),
    w: (prev?.w ?? 0) + (correct ? 0 : 1),
    ok: correct,
    box,
    due: now + (INTERVAL_DAYS[box] ?? 0) * DAY_MS,
    at: now,
  };
  const key = dayKey(now);
  const day = state.days[key] ?? { n: 0, ok: 0, ms: 0 };
  return {
    ...state,
    q: { ...state.q, [id]: stat },
    days: {
      ...state.days,
      [key]: { n: day.n + 1, ok: day.ok + (correct ? 1 : 0), ms: day.ms + elapsedMs },
    },
  };
}

/** Questions whose last answer was wrong, most recent first. */
export function mistakeIds(state: State): string[] {
  return Object.entries(state.q)
    .filter(([, s]) => !s.ok)
    .sort((a, b) => b[1].at - a[1].at)
    .map(([id]) => id);
}

/** Questions answered correctly that are due for repetition, most overdue first. */
export function dueIds(state: State, now: number): string[] {
  return Object.entries(state.q)
    .filter(([, s]) => s.ok && s.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
}

export interface Tally {
  total: number;
  answered: number;
  correct: number;
}

/** Progress over a set of questions (by their last answer). */
export function tally(state: State, qids: string[]): Tally {
  let answered = 0;
  let correct = 0;
  for (const id of qids) {
    const s = state.q[id];
    if (!s) continue;
    answered++;
    if (s.ok) correct++;
  }
  return { total: qids.length, answered, correct };
}

export function totals(state: State): { answers: number; correct: number; ms: number } {
  let answers = 0;
  let correct = 0;
  let ms = 0;
  for (const d of Object.values(state.days)) {
    answers += d.n;
    correct += d.ok;
    ms += d.ms;
  }
  return { answers, correct, ms };
}

/** Consecutive days with at least one answer, ending today (or yesterday if today is empty). */
export function streak(state: State, now: number): number {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  if (!state.days[dayKey(d.getTime())]) d.setDate(d.getDate() - 1);
  let count = 0;
  while (state.days[dayKey(d.getTime())]) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

// ---------- sessions ----------

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

/** Deterministic PRNG from a string, so option order is stable for a session + question. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function optionOrder(sessionId: string, questionId: string, count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  return shuffle(order, seededRandom(`${sessionId}|${questionId}`));
}

export function newSession(
  mode: SessionMode,
  title: LocalText,
  qids: string[],
  now: number,
  examId?: string,
): Session {
  const exam =
    mode === "exam"
      ? { durationMs: qids.length * EXAM_MS_PER_QUESTION, ...(examId ? { id: examId } : {}) }
      : undefined;
  return {
    ...(exam ? { exam } : {}),
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    title,
    qids,
    index: 0,
    results: qids.map(() => null),
    startedAt: now,
    ms: 0,
  };
}

/**
 * Questions for a topic run: the ones not answered yet, in order.
 * If everything was answered already, the whole topic again.
 */
export function topicRun(state: State, qids: string[]): string[] {
  const rest = qids.filter((id) => !state.q[id]);
  return rest.length > 0 ? rest : qids;
}

export function isFinished(session: Session): boolean {
  return session.index >= session.qids.length;
}

export function sessionScore(session: Session): { answered: number; correct: number } {
  let answered = 0;
  let correct = 0;
  for (const r of session.results) {
    if (r === null) continue;
    answered++;
    correct += r;
  }
  return { answered, correct };
}

/** Records the answer to the current question of the active session. */
export function answerCurrent(
  state: State,
  correct: boolean,
  now: number,
  elapsedMs: number,
): State {
  const s = state.session;
  if (!s || isFinished(s) || s.results[s.index] !== null) return state;
  const id = s.qids[s.index];
  if (id === undefined) return state;
  const results = [...s.results];
  results[s.index] = correct ? 1 : 0;
  const next = recordAnswer(state, id, correct, now, elapsedMs);
  return { ...next, session: { ...s, results, ms: s.ms + elapsedMs } };
}

/** Stores the exam result once the session is over. */
function finalize(state: State, session: Session, now: number): State {
  if (!session.exam || !isFinished(session)) return { ...state, session };
  const { correct } = sessionScore(session);
  const result: ExamResult = {
    ...(session.exam.id ? { exam: session.exam.id } : {}),
    at: now,
    total: session.qids.length,
    correct,
    ms: Math.min(now - session.startedAt, session.exam.durationMs),
  };
  return { ...state, session, exams: [result, ...state.exams].slice(0, EXAM_HISTORY) };
}

export function advance(state: State, now: number): State {
  const s = state.session;
  if (!s || isFinished(s)) return state;
  return finalize(state, { ...s, index: s.index + 1 }, now);
}

/** Ends the session right away (exam time is over, or the student hands it in early). */
export function finish(state: State, now: number): State {
  const s = state.session;
  if (!s || isFinished(s)) return state;
  return finalize(state, { ...s, index: s.qids.length }, now);
}

/** Milliseconds left in an exam session; Infinity for sessions without a time limit. */
export function timeLeft(session: Session, now: number): number {
  if (!session.exam) return Number.POSITIVE_INFINITY;
  return Math.max(0, session.startedAt + session.exam.durationMs - now);
}

/** Parses persisted JSON, falling back to an empty state on anything unexpected. */
export function parseState(raw: string | null): State {
  if (!raw) return emptyState();
  try {
    const data = JSON.parse(raw) as Partial<State> | null;
    if (data?.v !== 1 || !data.q || !data.days) {
      return emptyState();
    }
    if (typeof data.q !== "object" || typeof data.days !== "object") {
      return emptyState();
    }
    const state = { ...emptyState(), ...data } as State;
    if (!Array.isArray(state.exams)) state.exams = [];
    // Progress saved before lessons existed has no list of read lessons.
    if (!Array.isArray(state.read)) state.read = [];
    state.read = state.read.filter((key): key is string => typeof key === "string");
    if (!Number.isFinite(state.prefsAt)) delete state.prefsAt;
    if (!Number.isFinite(state.resetAt)) delete state.resetAt;
    // Progress saved before courses has none, which means the student was not asked yet.
    if (state.course !== null && !COURSES.includes(state.course as Course)) delete state.course;
    if (!Number.isFinite(state.courseAt)) delete state.courseAt;
    // Sessions saved by an older version had a plain-string title.
    if (state.session && typeof state.session.title === "string") {
      state.session = { ...state.session, title: { uk: state.session.title } };
    }
    return state;
  } catch {
    return emptyState();
  }
}
