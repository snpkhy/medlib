import { useSyncExternalStore } from "react";

/** Minimal hash router: works on any static host and inside the Telegram webview. */

function current(): string {
  const hash = window.location.hash.replace(/^#/, "");
  return hash.startsWith("/") ? hash : "/";
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, current);
}

export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  if (path === current()) return;
  if (opts.replace) {
    window.location.replace(`#${path}`);
  } else {
    window.location.hash = path;
  }
  window.scrollTo(0, 0);
}

/** "Up" navigation to a known parent screen; deterministic even after a deep link. */
export function up(parent: string): void {
  navigate(parent, { replace: true });
}
