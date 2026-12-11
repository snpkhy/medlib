import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markRead } from "../src/lib/lesson";
import { emptyState, recordAnswer, type State } from "../src/lib/progress";
import { createSync, SAVE_DELAY_MS } from "../src/lib/sync";

const T0 = new Date(2026, 10, 28, 10, 0, 0).getTime();
const URL = "https://api.test/v1/me/progress";

/** A fake of the progress routes and of the app's store. */
function setup(server: unknown = null, local: State = emptyState()) {
  const world = {
    server,
    local,
    offline: false,
    /** An API from before reset times: its DELETE answers no `resetAt`. */
    oldApi: false,
    pending: null as number | null,
    resetAt: null as string | null,
    now: T0 + 60_000,
    calls: [] as string[],
  };
  const sync = createSync({
    url: URL,
    initData: "query_id=1&hash=abc",
    fetch: async (url, init) => {
      const method = init.method ?? "GET";
      world.calls.push(method);
      expect(url).toBe(URL);
      expect(new Headers(init.headers).get("authorization")).toBe("tma query_id=1&hash=abc");
      if (world.offline) throw new TypeError("offline");
      if (method === "GET") {
        return Response.json({ state: world.server, updatedAt: null, resetAt: world.resetAt });
      }
      if (method === "DELETE") {
        const { resetAt } = JSON.parse(String(init.body)) as { resetAt: number };
        world.server = null;
        world.resetAt = new Date(Math.min(resetAt, world.now)).toISOString();
        return Response.json(world.oldApi ? { ok: true } : { ok: true, resetAt: world.resetAt });
      }
      world.server = JSON.parse(String(init.body));
      return Response.json({ ok: true });
    },
    get: () => world.local,
    replace: (state) => {
      world.local = state;
    },
    resetPending: {
      get: () => world.pending,
      set: (value) => {
        world.pending = value;
      },
    },
  });
  return { world, sync };
}

const answered = (id: string, now = T0) => recordAnswer(emptyState(), id, true, now);

describe("progress sync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("on start merges the server's progress with the local one and saves the result", async () => {
    const { world, sync } = setup(answered("a"), answered("b"));
    await sync.start();
    expect(Object.keys(world.local.q).sort()).toEqual(["a", "b"]);
    expect(world.server).toEqual(world.local);
  });

  it("saves the local progress when the server has none", async () => {
    const { world, sync } = setup(null, answered("b"));
    await sync.start();
    expect(world.server).toEqual(world.local);
  });

  it("saves once after a burst of changes", async () => {
    const { world, sync } = setup();
    for (const id of ["a", "b", "c"]) {
      world.local = recordAnswer(world.local, id, true, T0);
      sync.changed();
    }
    expect(world.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(world.calls).toEqual(["GET", "PUT"]);
    expect(world.server).toEqual(world.local);
  });

  it("saves a waiting change at once when flushed", async () => {
    const { world, sync } = setup(null, answered("a"));
    sync.changed();
    await sync.flush();
    expect(world.calls).toEqual(["GET", "PUT"]);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(world.calls).toEqual(["GET", "PUT"]);
  });

  it("does not overwrite what another device saved meanwhile", async () => {
    const { world, sync } = setup(null, answered("a"));
    await sync.start();
    world.server = recordAnswer(world.server as State, "other", true, T0);
    world.local = recordAnswer(world.local, "b", true, T0);
    sync.changed();
    await sync.flush();
    expect(Object.keys((world.server as State).q).sort()).toEqual(["a", "b", "other"]);
  });

  it("keeps working offline and never writes before it has read the server", async () => {
    const { world, sync } = setup(answered("a"), answered("b"));
    world.offline = true;
    await sync.start();
    expect(world.local).toEqual(answered("b"));
    expect(world.calls).toEqual(["GET"]);
    world.offline = false;
    sync.changed();
    await sync.flush();
    expect(Object.keys((world.server as State).q).sort()).toEqual(["a", "b"]);
  });

  it("leaves a state of a newer app version on the server alone", async () => {
    const newer = { v: 2, q: {}, days: {} };
    const { world, sync } = setup(newer, answered("b"));
    await sync.start();
    expect(world.calls).toEqual(["GET"]);
    expect(world.server).toEqual(newer);
  });

  it("reset deletes the server's progress, so the merge cannot bring it back", async () => {
    const { world, sync } = setup(answered("a"), answered("a"));
    world.local = emptyState();
    await sync.reset(world.now);
    expect(world.calls[0]).toBe("DELETE");
    expect(world.local.q).toEqual({});
    expect((world.server as State).q).toEqual({});
    expect(world.pending).toBeNull();
  });

  it("marks its own reset as applied", async () => {
    const { world, sync } = setup();
    await sync.reset(world.now);
    expect(world.pending).toBeNull();
    expect(world.local.resetAt).toBe(world.now);
  });

  it("remembers a reset made offline and applies it before reading again", async () => {
    const { world, sync } = setup(answered("a"));
    world.offline = true;
    await sync.reset(world.now);
    expect(world.pending).toBe(world.now);
    world.offline = false;
    await sync.start();
    expect(world.calls.slice(-3)).toEqual(["DELETE", "GET", "PUT"]);
    expect(world.local.q).toEqual({});
  });

  it("drops an answer from the server that was read just before a reset", async () => {
    const { world, sync } = setup(answered("a"), answered("a"));
    const started = sync.start();
    // Let the GET go out, then reset while its answer is on the way.
    await Promise.resolve();
    await Promise.resolve();
    world.local = emptyState();
    const reset = sync.reset(world.now);
    await Promise.all([started, reset]);
    expect(world.local.q).toEqual({});
    expect((world.server as State).q).toEqual({});
  });

  it("drops progress older than a reset made on another device", async () => {
    const { world, sync } = setup(null, answered("a"));
    world.resetAt = new Date(T0 + 1000).toISOString();
    await sync.start();
    expect(world.local.q).toEqual({});
    expect((world.server as State).q).toEqual({});
  });

  it("drops old progress that another device saved again after the reset", async () => {
    const { world, sync } = setup(answered("a"));
    world.resetAt = new Date(T0 + 1000).toISOString();
    await sync.start();
    expect(world.local.q).toEqual({});
    expect((world.server as State).q).toEqual({});
  });

  it("applies a reset once, so later progress stays", async () => {
    const { world, sync } = setup(null, answered("a"));
    world.resetAt = new Date(T0 + 1000).toISOString();
    await sync.start();
    world.local = markRead(world.local, "s", "a");
    await sync.start();
    expect(world.local.read).toEqual(["s/a"]);
    expect((world.server as State).read).toEqual(["s/a"]);
  });

  it("keeps the answers given after a reset made offline", async () => {
    const { world, sync } = setup(answered("a"));
    world.offline = true;
    await sync.reset(world.now);
    world.local = answered("b", T0 + 1000);
    world.offline = false;
    await sync.start();
    expect(Object.keys(world.local.q)).toEqual(["b"]);
    expect(Object.keys((world.server as State).q)).toEqual(["b"]);
  });

  it("stamps a reset with the time the user made it, not the time it reached the server", async () => {
    const { world, sync } = setup(answered("a"));
    world.offline = true;
    await sync.reset(T0 + 1000);
    world.offline = false;
    await sync.start();
    expect(world.resetAt).toBe(new Date(T0 + 1000).toISOString());
    expect(world.local.resetAt).toBe(T0 + 1000);
  });

  it("keeps its own reset time when the server's answer has none", async () => {
    const { world, sync } = setup();
    world.offline = true;
    await sync.reset(T0 + 1000);
    world.offline = false;
    world.oldApi = true;
    await sync.start();
    expect(world.local.resetAt).toBe(T0 + 1000);
  });
});
