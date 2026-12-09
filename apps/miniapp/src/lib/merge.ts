/**
 * Joins the progress saved on this device with the one saved on the server, so that answers
 * given on any device survive.
 */
import { EXAM_HISTORY, type ExamResult, type State } from "./progress";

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
  };
}
