/**
 * Joins the progress saved on this device with the one saved on the server, so that answers
 * given on any device survive.
 */
import { type DayStat, dayKey, EXAM_HISTORY, type ExamResult, type State } from "./progress";

function mergeRecords<T>(
  local: Record<string, T>,
  remote: Record<string, T>,
  pick: (mine: T, theirs: T) => T,
): Record<string, T> {
  const merged = { ...local };
  for (const [key, theirs] of Object.entries(remote)) {
    const mine = merged[key];
    merged[key] = mine === undefined ? theirs : pick(mine, theirs);
  }
  return merged;
}

function mergeExams(local: ExamResult[], remote: ExamResult[]): ExamResult[] {
  const byRun = new Map([...remote, ...local].map((e) => [`${e.at}|${e.exam ?? ""}`, e]));
  return [...byRun.values()].sort((a, b) => b.at - a.at).slice(0, EXAM_HISTORY);
}

/** Theme and language: the side that chose them last wins. */
function mergePrefs(local: State, remote: State): Pick<State, "theme" | "lang" | "prefsAt"> {
  const mine = local.prefsAt ?? 0;
  const theirs = remote.prefsAt ?? 0;
  if (mine === theirs) {
    return {
      theme: local.theme === "auto" ? remote.theme : local.theme,
      lang: local.lang ?? remote.lang,
    };
  }
  const { theme, lang, prefsAt } = mine > theirs ? local : remote;
  return { theme, lang, ...(prefsAt ? { prefsAt } : {}) };
}

/**
 * Course: the side that chose it last wins. Undated on both sides, a chosen course beats a skip,
 * and a skip beats not having been asked.
 */
function mergeCourse(local: State, remote: State): Pick<State, "course" | "courseAt"> {
  const mine = local.courseAt ?? 0;
  const theirs = remote.courseAt ?? 0;
  let winner = mine > theirs ? local : remote;
  if (mine === theirs) {
    const useLocal = typeof local.course === "number" || remote.course === undefined;
    winner = useLocal ? local : remote;
  }
  const { course, courseAt } = winner;
  return {
    ...(course !== undefined ? { course } : {}),
    ...(courseAt ? { courseAt } : {}),
  };
}

/**
 * Forgets what was recorded before a reset made at `resetAt`, unless that reset is applied
 * already; theme, language and course stay. Read lessons carry no date, so all of them go.
 */
export function applyReset(state: State, resetAt: number): State {
  if ((state.resetAt ?? 0) >= resetAt) return state;
  const q = Object.fromEntries(Object.entries(state.q).filter(([, s]) => s.at >= resetAt));
  const resetDay = dayKey(resetAt);
  const days: Record<string, DayStat> = Object.fromEntries(
    Object.entries(state.days).filter(([day]) => day > resetDay),
  );
  // Day totals have no time of day: count the day of the reset again from the answers kept.
  const sameDay = Object.values(q).filter((s) => dayKey(s.at) === resetDay);
  if (sameDay.length > 0) {
    days[resetDay] = { n: sameDay.length, ok: sameDay.filter((s) => s.ok).length, ms: 0 };
  }
  return {
    ...state,
    q,
    days,
    session: state.session && state.session.startedAt >= resetAt ? state.session : null,
    exams: state.exams.filter((e) => e.at >= resetAt),
    read: [],
    resetAt,
  };
}

/**
 * Per question the later answer wins. A day both sides know keeps the larger counts: they are
 * mostly copies of the same history, so adding them up would count answers twice. The unfinished
 * test stays the one of this device, so that a closed test does not come back from the server.
 */
export function mergeState(local: State, remote: State): State {
  return {
    ...remote,
    ...local,
    q: mergeRecords(local.q, remote.q, (mine, theirs) => (theirs.at > mine.at ? theirs : mine)),
    days: mergeRecords(local.days, remote.days, (mine, theirs) => ({
      n: Math.max(mine.n, theirs.n),
      ok: Math.max(mine.ok, theirs.ok),
      ms: Math.max(mine.ms, theirs.ms),
    })),
    exams: mergeExams(local.exams, remote.exams),
    read: [...new Set([...local.read, ...remote.read])],
    ...mergePrefs(local, remote),
    ...mergeCourse(local, remote),
  };
}
