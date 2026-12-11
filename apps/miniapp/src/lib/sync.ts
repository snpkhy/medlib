/**
 * Keeps the progress of a Telegram user on the server. Every save first reads what is there and
 * merges it in, so one device never overwrites the answers of another. Any failure leaves the
 * local progress as it is; the next change or the next start tries again.
 */
import { mergeState } from "./merge";
import { parseState, type State } from "./progress";

export const SAVE_DELAY_MS = 2000;

export interface SyncDeps {
  /** Full URL of `/v1/me/progress`. */
  url: string;
  initData: string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  get(): State;
  /** Takes over a merged state; must not report it back through `changed`. */
  replace(state: State): void;
  /** Whether a reset still has to reach the server; kept across app restarts. */
  resetPending: { get(): boolean; set(pending: boolean): void };
}

export interface Sync {
  /** Reads the server's progress, merges it in and saves the result. */
  start(): Promise<void>;
  /** The local progress changed: save it after a short quiet time. */
  changed(): void;
  /** The progress was reset: delete the server's copy, so the merge cannot bring it back. */
  reset(): Promise<void>;
  /** Saves a waiting change at once. */
  flush(): Promise<void>;
}

export function createSync(deps: SyncDeps): Sync {
  let queue: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Resets so far; an exchange that started before one must not use what it has read. */
  let resets = 0;

  const request = (method: "GET" | "PUT" | "DELETE", body?: string): Promise<Response> =>
    deps.fetch(deps.url, {
      method,
      headers: {
        authorization: `tma ${deps.initData}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body } : {}),
    });

  async function exchange(): Promise<void> {
    const seen = resets;
    if (deps.resetPending.get()) {
      const res = await request("DELETE");
      // 404: there was nothing to delete.
      if ((!res.ok && res.status !== 404) || seen !== resets) return;
      deps.resetPending.set(false);
    }
    const res = await request("GET");
    if (!res.ok) return;
    const { state } = (await res.json()) as { state: { v?: unknown } | null };
    if (seen !== resets) return;
    if (state) {
      // Saved by a newer version of the app: merging would throw away what this one cannot read.
      if (state.v !== 1) return;
      deps.replace(mergeState(deps.get(), parseState(JSON.stringify(state))));
    }
    await request("PUT", JSON.stringify(deps.get()));
  }

  /** Exchanges run one at a time, in the order they were asked for. */
  function run(): Promise<void> {
    queue = queue.then(exchange).catch(() => {
      // Offline or a broken answer: localStorage still has everything.
    });
    return queue;
  }

  function cancelWaiting(): boolean {
    const waiting = timer !== undefined;
    clearTimeout(timer);
    timer = undefined;
    return waiting;
  }

  return {
    start: run,
    changed() {
      cancelWaiting();
      timer = setTimeout(() => {
        timer = undefined;
        void run();
      }, SAVE_DELAY_MS);
    },
    reset() {
      resets++;
      deps.resetPending.set(true);
      cancelWaiting();
      return run();
    },
    flush() {
      return cancelWaiting() ? run() : queue;
    },
  };
}
