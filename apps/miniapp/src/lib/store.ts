import { useSyncExternalStore } from "react";
import { apiUrl } from "./data";
import { markRead } from "./lesson";
import {
  advance,
  answerCurrent,
  chooseCourse,
  emptyState,
  finish,
  newSession,
  parseState,
  resetProgress,
  type SessionMode,
  type State,
  setPrefs,
  skipCourse,
  type Theme,
} from "./progress";
import { createSync } from "./sync";
import { tgInitData } from "./tg";
import type { Course, Lang, LocalText } from "./types";

const KEY = "medlib:progress:v1";
/** Set while a reset has not reached the server yet. */
const RESET_KEY = "medlib:progress:reset";

function load(): State {
  try {
    return parseState(localStorage.getItem(KEY));
  } catch {
    return emptyState();
  }
}

let state: State = load();
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of listeners) l();
}

function apply(next: State): void {
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be blocked (private mode, quota). The app keeps working in memory.
  }
  notify();
}

/** When the user made a reset that has not reached the server yet (ms). */
let resetWaiting: number | null = null;
try {
  const saved = localStorage.getItem(RESET_KEY);
  if (saved !== null) resetWaiting = Number.isFinite(Number(saved)) ? Number(saved) : Date.now();
} catch {
  // Blocked storage: the flag lives as long as the page.
}

const initData = tgInitData();

/** Progress goes to the server only in Telegram, in a build that has the content API. */
const sync =
  apiUrl && initData
    ? createSync({
        url: `${apiUrl}/v1/me/progress`,
        initData,
        fetch: (url, init) => fetch(url, init),
        get: () => state,
        replace: apply,
        resetPending: {
          get: () => resetWaiting,
          set(at) {
            resetWaiting = at;
            try {
              if (at !== null) localStorage.setItem(RESET_KEY, String(at));
              else localStorage.removeItem(RESET_KEY);
            } catch {
              // See above.
            }
          },
        },
      })
    : null;

export const progressSynced = sync !== null;

/** True until the first exchange with the server is over, whether it worked or not. */
let syncing = progressSynced;

/** Fetches and merges the server's progress; call once when the app starts. */
export function startSync(): void {
  if (!sync) return;
  void sync.start().then(() => {
    syncing = false;
    notify();
  });
  // Telegram may close the app at any moment, so do not wait out the delay.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void sync.flush();
  });
}

function set(next: State): void {
  if (next === state) return;
  apply(next);
  sync?.changed();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): State {
  return state;
}

export function useAppState(): State {
  return useSyncExternalStore(subscribe, getState);
}

/** For questions the server may already hold the answer to, such as the course. */
export function useSyncing(): boolean {
  return useSyncExternalStore(subscribe, () => syncing);
}

export const actions = {
  chooseCourse(course: Course | null): void {
    set(chooseCourse(state, course, Date.now()));
  },
  skipCourse(): void {
    set(skipCourse(state));
  },
  startSession(mode: SessionMode, title: LocalText, qids: string[], examId?: string): void {
    if (qids.length === 0) return;
    set({ ...state, session: newSession(mode, title, qids, Date.now(), examId) });
  },
  answer(correct: boolean, elapsedMs: number): void {
    set(answerCurrent(state, correct, Date.now(), elapsedMs));
  },
  next(): void {
    set(advance(state, Date.now()));
  },
  finishSession(): void {
    set(finish(state, Date.now()));
  },
  setLang(lang: Lang): void {
    set(setPrefs(state, { lang }, Date.now()));
  },
  closeSession(): void {
    set({ ...state, session: null });
  },
  setTheme(theme: Theme): void {
    set(setPrefs(state, { theme }, Date.now()));
  },
  markRead(subjectId: string, topicId: string): void {
    set(markRead(state, subjectId, topicId));
  },
  resetProgress(): void {
    void sync?.reset(Date.now());
    set(resetProgress(state));
  },
};
