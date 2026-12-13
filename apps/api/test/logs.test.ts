import { env } from "cloudflare:workers";
import type { LogPage } from "@medlib/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { createHandler } from "../src/handler";
import { PAGE_SIZE, writeLog } from "../src/logs";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const ownerToken = await sign(key, validClaims());
const tokenFor = (email: string) => sign(key, validClaims({ email }));

async function readLogs(query = "", token = ownerToken): Promise<LogPage> {
  const res = await call(key, `/v1/admin/logs${query}`, { token });
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  return (await res.json()) as LogPage;
}

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM logs").run();
});

describe("logs", () => {
  it("records a change with who made it, and not plain reads", async () => {
    const body = JSON.stringify({ name: { uk: "Предмет" } });
    expect(
      (await call(key, "/v1/admin/subjects/l1", { method: "PUT", token: ownerToken, body })).status,
    ).toBe(200);
    await call(key, "/v1/admin/me", { token: ownerToken });
    await call(key, "/v1/catalog");

    const { entries, next } = await readLogs();
    expect(next).toBeNull();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      level: "info",
      actor: "editor@example.com",
      method: "PUT",
      target: "admin/subjects/l1",
      status: 200,
      message: null,
    });
  });

  it("says whether a save created or changed something, and what changed", async () => {
    const put = (body: unknown) =>
      call(key, "/v1/admin/subjects/l3", {
        method: "PUT",
        token: ownerToken,
        body: JSON.stringify(body),
      });
    expect((await put({ name: { uk: "Латина" } })).status).toBe(200);
    expect((await put({ name: { uk: "Латинська мова" } })).status).toBe(200);
    expect((await put({ name: { uk: "Латинська мова" } })).status).toBe(200);
    expect(
      (await call(key, "/v1/admin/subjects/l3", { method: "DELETE", token: ownerToken })).status,
    ).toBe(200);

    const [deleted, same, changed, created] = (await readLogs()).entries;
    expect(created).toMatchObject({ action: "created", changes: null });
    expect(changed).toMatchObject({
      action: "updated",
      changes: [{ field: "nameUk", from: "Латина", to: "Латинська мова" }],
    });
    expect(same).toMatchObject({ action: "updated", changes: [] });
    expect(deleted).toMatchObject({ action: "deleted", method: "DELETE" });
    expect(created?.requestId).toEqual(expect.any(String));
    expect(created?.durationMs).toEqual(expect.any(Number));
  });

  it("names a long field without copying its text", async () => {
    await call(key, "/v1/admin/subjects/l4", {
      method: "PUT",
      token: ownerToken,
      body: JSON.stringify({ name: { uk: "Предмет" } }),
    });
    await call(key, "/v1/admin/topics/l4/t1", {
      method: "PUT",
      token: ownerToken,
      body: JSON.stringify({ num: "1", title: { uk: "Тема" } }),
    });
    const question = (q: string, a: number) =>
      call(key, "/v1/admin/questions/l4/t1/1", {
        method: "PUT",
        token: ownerToken,
        body: JSON.stringify({ q, o: ["A", "B", "C"], e: ["", "", ""], a }),
      });
    expect((await question("Питання?", 0)).status).toBe(200);
    expect((await question("Інше питання?", 2)).status).toBe(200);
    const [entry] = (await readLogs()).entries;
    expect(entry?.changes).toEqual([{ field: "q" }, { field: "answer", from: "0", to: "2" }]);
  });

  it("logs a change of courses with the old and new list", async () => {
    const put = (path: string, body: unknown, token = ownerToken) =>
      call(key, path, { method: "PUT", token, body: JSON.stringify(body) });
    await put("/v1/admin/subjects/l6", { name: { uk: "Предмет" } });
    expect((await put("/v1/admin/subjects/l6/courses", { courses: [1] })).status).toBe(200);
    expect((await put("/v1/admin/subjects/l6/courses", { courses: [1, 2] })).status).toBe(200);
    const [changed, first] = (await readLogs()).entries;
    expect(first).toMatchObject({
      action: "updated",
      target: "admin/subjects/l6/courses",
      changes: [{ field: "courses", from: null, to: "1" }],
    });
    expect(changed?.changes).toEqual([{ field: "courses", from: "1", to: "1,2" }]);
  });

  it("refuses a change of courses by a viewer", async () => {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO users (email, role, added_by) VALUES ('look6@example.com', 'viewer', 't')",
    ).run();
    const res = await call(key, "/v1/admin/subjects/l6/courses", {
      method: "PUT",
      token: await tokenFor("look6@example.com"),
      body: JSON.stringify({ courses: [1] }),
    });
    expect(res.status).toBe(403);
    const [entry] = (await readLogs()).entries;
    expect(entry).toMatchObject({ level: "warn", status: 403, actor: "look6@example.com" });
  });

  it("logs a role change with both roles", async () => {
    const put = (role: string) =>
      call(key, "/v1/admin/users/new%40example.com", {
        method: "PUT",
        token: ownerToken,
        body: JSON.stringify({ role }),
      });
    expect((await put("viewer")).status).toBe(200);
    expect((await put("editor")).status).toBe(200);
    const [changed, created] = (await readLogs()).entries;
    expect(created).toMatchObject({ action: "created" });
    expect(changed?.changes).toEqual([{ field: "role", from: "viewer", to: "editor" }]);
  });

  it("names the request in every answer and in its log entry", async () => {
    const res = await call(key, "/v1/admin/subjects/l5", {
      method: "PUT",
      token: ownerToken,
      body: JSON.stringify({ name: { uk: "Предмет" } }),
    });
    const id = res.headers.get("x-request-id");
    expect(id).toBeTruthy();
    expect((await readLogs()).entries[0]?.requestId).toBe(id);
  });

  it("records a refused change with the reason", async () => {
    const res = await call(key, "/v1/admin/subjects/l2", {
      method: "PUT",
      token: ownerToken,
      body: "{not json",
    });
    expect(res.status).toBe(400);
    const [entry] = (await readLogs()).entries;
    expect(entry).toMatchObject({ level: "warn", status: 400, message: "body must be valid JSON" });
  });

  it("records a signed-in account that is not a user", async () => {
    await call(key, "/v1/admin/me", { token: await tokenFor("stranger@example.com") });
    const [entry] = (await readLogs()).entries;
    expect(entry).toMatchObject({ level: "warn", actor: "stranger@example.com", status: 403 });
  });

  it("records a server failure without showing its details to the caller", async () => {
    const handler = createHandler({ loadKeys: async () => [key.jwk], now: () => 0 });
    // A database that fails every read, except that the log can still be written.
    const db = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === "prepare") {
          return (sql: string) => {
            if (sql.includes("logs")) return target.prepare(sql);
            throw new Error("D1 is down");
          };
        }
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const fetch = handler.fetch;
    if (!fetch) throw new Error("no fetch");
    const res = await fetch(
      new Request("https://api.test/v1/catalog") as Request<unknown, IncomingRequestCfProperties>,
      { ...env, DB: db },
      {} as ExecutionContext,
    );
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string; requestId: string };
    expect(JSON.stringify(body)).not.toContain("D1 is down");
    expect(body.requestId).toBe(res.headers.get("x-request-id"));
    const [entry] = (await readLogs("?level=error")).entries;
    expect(entry).toMatchObject({
      level: "error",
      target: "catalog",
      message: "D1 is down",
      requestId: body.requestId,
    });
    expect(entry?.details).toContain("D1 is down");
  });

  it("filters by level and pages from newest to oldest", async () => {
    for (let i = 0; i < PAGE_SIZE + 2; i++) {
      await writeLog(env.DB, {
        level: i % 2 ? "warn" : "info",
        actor: null,
        method: "PUT",
        target: `admin/subjects/s${i}`,
        status: 200,
        message: null,
      });
    }
    const first = await readLogs();
    expect(first.entries).toHaveLength(PAGE_SIZE);
    expect(first.entries[0]?.target).toBe(`admin/subjects/s${PAGE_SIZE + 1}`);
    expect(first.next).not.toBeNull();
    const second = await readLogs(`?before=${first.next}`);
    expect(second.entries.map((e) => e.target)).toEqual(["admin/subjects/s1", "admin/subjects/s0"]);
    expect(second.next).toBeNull();

    const warns = await readLogs("?level=warn");
    expect(warns.entries.every((e) => e.level === "warn")).toBe(true);
  });

  it("checks the query and the role", async () => {
    expect((await call(key, "/v1/admin/logs?level=debug", { token: ownerToken })).status).toBe(400);
    expect((await call(key, "/v1/admin/logs?before=-1", { token: ownerToken })).status).toBe(400);
    expect((await call(key, "/v1/admin/logs", { method: "POST", token: ownerToken })).status).toBe(
      405,
    );
    await env.DB.prepare(
      "INSERT INTO users (email, role, added_by) VALUES ('look@example.com', 'viewer', 't')",
    ).run();
    await env.DB.prepare(
      "INSERT INTO users (email, role, added_by) VALUES ('edit@example.com', 'editor', 't')",
    ).run();
    const viewer = await tokenFor("look@example.com");
    expect((await call(key, "/v1/admin/logs", { token: viewer })).status).toBe(403);
    const editor = await tokenFor("edit@example.com");
    expect((await call(key, "/v1/admin/logs", { token: editor })).status).toBe(403);
    expect((await call(key, "/v1/admin/logs")).status).toBe(401);
  });

  it("drops entries older than 30 days when it writes", async () => {
    await env.DB.prepare(
      "INSERT INTO logs (at, level, method, target, status) VALUES (datetime('now', '-31 days'), 'info', 'PUT', 'old', 200)",
    ).run();
    await writeLog(env.DB, {
      level: "info",
      actor: null,
      method: "PUT",
      target: "new",
      status: 200,
      message: null,
    });
    const { entries } = await readLogs();
    expect(entries.map((e) => e.target)).toEqual(["new"]);
  });
});
