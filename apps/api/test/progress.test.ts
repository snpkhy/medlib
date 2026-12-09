import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { MAX_PROGRESS_BYTES } from "../src/progress";
import { call, initDataFor, makeKey, NOW } from "./helpers";

const key = await makeKey("k1");
const APP = "https://app.test";
const PATH = "/v1/me/progress";

const state = {
  v: 1,
  q: { "anatomy/topic1/1": { c: 1, w: 0, ok: true, box: 1, due: 1, at: 1 } },
  days: { "2026-12-10": { n: 1, ok: 1, ms: 5000 } },
  session: null,
  theme: "dark",
  lang: "en",
  exams: [],
  read: ["anatomy/topic1"],
};

const auth = (id: number, age?: number) => ({ authorization: `tma ${initDataFor(id, age)}` });
const get = (id: number) => call(key, PATH, { headers: auth(id) });
const put = (id: number, body: unknown) =>
  call(key, PATH, { method: "PUT", headers: auth(id), body: JSON.stringify(body) });
const reset = (id: number, body?: unknown) =>
  call(key, PATH, {
    method: "DELETE",
    headers: auth(id),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const stored = (id: number) =>
  env.DB.prepare("SELECT state FROM progress WHERE user_id = ?")
    .bind(id)
    .first<{ state: string }>();

describe("/v1/me/progress sign-in", () => {
  it("refuses a request without init data", async () => {
    const res = await call(key, PATH);
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await call(key, PATH, { headers: { authorization: "Bearer x" } })).status).toBe(401);
  });

  it("refuses forged init data and writes nothing", async () => {
    const forged = initDataFor(501).replace("%22id%22%3A501", "%22id%22%3A502");
    const headers = { authorization: `tma ${forged}` };
    expect((await call(key, PATH, { headers })).status).toBe(401);
    const res = await call(key, PATH, { method: "PUT", headers, body: JSON.stringify(state) });
    expect(res.status).toBe(401);
    expect(await stored(502)).toBeNull();
    expect(await stored(501)).toBeNull();
  });

  it("refuses init data older than 24 hours", async () => {
    const res = await call(key, PATH, { headers: auth(503, 24 * 60 * 60 + 1) });
    expect(res.status).toBe(401);
  });

  it("is closed when the bot token is not configured", async () => {
    const res = await call(key, PATH, { headers: auth(504) }, { BOT_TOKEN: "" });
    expect(res.status).toBe(503);
  });
});

describe("/v1/me/progress", () => {
  it("answers null for a user with nothing saved", async () => {
    const res = await get(601);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ state: null, updatedAt: null, resetAt: null });
  });

  it("saves the state and reads it back, theme and language included", async () => {
    const res = await put(602, state);
    expect(res.status).toBe(200);
    const updatedAt = new Date(NOW * 1000).toISOString();
    expect(await res.json()).toEqual({ ok: true, updatedAt });
    expect(await (await get(602)).json()).toEqual({ state, updatedAt, resetAt: null });
  });

  it("replaces the whole state on the next save and keeps fields it does not know", async () => {
    await put(603, state);
    const next = { ...state, q: {}, theme: "light", lang: null, prefsAt: 123 };
    expect((await put(603, next)).status).toBe(200);
    const saved = (await (await get(603)).json()) as { state: unknown };
    expect(saved.state).toEqual(next);
  });

  it("keeps each user's progress apart", async () => {
    await put(604, state);
    expect(await (await get(605)).json()).toEqual({ state: null, updatedAt: null, resetAt: null });
  });

  it("resets with DELETE: clears the state and remembers when", async () => {
    await put(606, state);
    const resetAt = new Date(NOW * 1000).toISOString();
    const res = await reset(606);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, resetAt });
    expect(await (await get(606)).json()).toEqual({ state: null, updatedAt: null, resetAt });
    expect(await stored(606)).toEqual({ state: "null" });
  });

  it("remembers a reset of a user with nothing saved", async () => {
    const resetAt = new Date(NOW * 1000).toISOString();
    expect((await reset(610)).status).toBe(200);
    expect(await (await get(610)).json()).toEqual({ state: null, updatedAt: null, resetAt });
    expect((await reset(610)).status).toBe(200);
  });

  it("takes the reset time from the app, so answers given after it while offline stay", async () => {
    const at = (NOW - 3600) * 1000;
    const resetAt = new Date(at).toISOString();
    const res = await reset(612, { resetAt: at });
    expect(await res.json()).toEqual({ ok: true, resetAt });
    expect(await (await get(612)).json()).toEqual({ state: null, updatedAt: null, resetAt });
  });

  it("never takes a reset time later than now", async () => {
    const res = await reset(613, { resetAt: (NOW + 3600) * 1000 });
    expect(await res.json()).toEqual({ ok: true, resetAt: new Date(NOW * 1000).toISOString() });
  });

  it("refuses a reset time that is not a time and writes nothing", async () => {
    for (const body of [{ resetAt: "soon" }, { resetAt: -1 }, { resetAt: 1.5 }, [], null]) {
      expect((await reset(614, body)).status).toBe(400);
    }
    expect(await stored(614)).toBeNull();
  });

  it("keeps the reset time when progress is saved again", async () => {
    await reset(611);
    await put(611, state);
    const now = new Date(NOW * 1000).toISOString();
    expect(await (await get(611)).json()).toEqual({ state, updatedAt: now, resetAt: now });
  });

  it("refuses a body that is not a progress state and writes nothing", async () => {
    const bad = [
      [],
      null,
      "x",
      { ...state, v: 0 },
      { ...state, q: [] },
      { ...state, days: null },
      { ...state, session: "x" },
      { ...state, theme: "pink" },
      { ...state, lang: "de" },
      { ...state, exams: {} },
      { ...state, read: [1] },
      { v: 1 },
    ];
    for (const body of bad) {
      expect((await put(607, body)).status).toBe(400);
    }
    const res = await call(key, PATH, { method: "PUT", headers: auth(607), body: "{" });
    expect(res.status).toBe(400);
    expect(await stored(607)).toBeNull();
  });

  it("refuses a body over the size limit with 413", async () => {
    const big = { ...state, read: ["x".repeat(MAX_PROGRESS_BYTES)] };
    expect((await put(608, big)).status).toBe(413);
    expect(await stored(608)).toBeNull();
  });

  it("answers 405 to other methods and 404 to other paths", async () => {
    expect((await call(key, PATH, { method: "POST", headers: auth(609) })).status).toBe(405);
    expect((await call(key, "/v1/me/other", { headers: auth(609) })).status).toBe(404);
    expect((await call(key, "/v1/me", { headers: auth(609) })).status).toBe(404);
  });
});

describe("/v1/me/progress CORS", () => {
  it("answers a preflight from the study app's origin", async () => {
    const res = await call(key, PATH, {
      method: "OPTIONS",
      headers: {
        origin: APP,
        "access-control-request-method": "PUT",
        "access-control-request-headers": "authorization, content-type",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
    expect(res.headers.get("access-control-allow-methods")).toBe("GET, PUT, DELETE");
    expect(res.headers.get("access-control-allow-headers")).toBe("authorization, content-type");
    expect(res.headers.get("vary")).toBe("Origin");
  });

  it("names the app's origin on answers, errors included", async () => {
    const ok = await call(key, PATH, { headers: { ...auth(701), origin: APP } });
    expect(ok.headers.get("access-control-allow-origin")).toBe(APP);
    const refused = await call(key, PATH, { headers: { origin: APP } });
    expect(refused.status).toBe(401);
    expect(refused.headers.get("access-control-allow-origin")).toBe(APP);
  });

  it("gives no CORS header to another origin", async () => {
    const evil = "https://evil.test";
    const res = await call(key, PATH, { headers: { ...auth(702), origin: evil } });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const pre = await call(key, PATH, { method: "OPTIONS", headers: { origin: evil } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBeNull();
  });
});
