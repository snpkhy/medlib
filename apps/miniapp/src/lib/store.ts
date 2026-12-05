import { useSyncExternalStore } from "react";
import { markRead } from "./lesson";
import {
  advance,
  answerCurrent,
  emptyState,
  finish,
  newSession,
  parseState,
  type SessionMode,
  type State,
  type Theme,
} from "./progress";
import type { Lang, LocalText } from "./types";

const KEY = "medlib:progress:v1";

function load(): State {
  try {
    return parseState(localStorage.getItem(KEY));
  } catch {
    return emptyState();
  }
}

let state: State = load();
const listeners = new Set<() => void>();

function set(next: State): void {
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be blocked (private mode, quota). The app keeps working in memory.
  }
  for (const l of listeners) l();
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

export const actions = {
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
    set({ ...state, lang });
  },
  closeSession(): void {
    set({ ...state, session: null });
  },
  setTheme(theme: Theme): void {
    set({ ...state, theme });
  },
  markRead(subjectId: string, topicId: string): void {
    set(markRead(state, subjectId, topicId));
  },
  resetProgress(): void {
    set({ ...emptyState(), theme: state.theme, lang: state.lang });
  },
};
