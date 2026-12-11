import { env } from "cloudflare:workers";
import { parseKeyInput } from "@medlib/shared";
import { describe, expect, it } from "vitest";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const tokenFor = (email: string) => sign(key, validClaims({ email }));

async function addUser(email: string, role: string): Promise<void> {
  await env.DB.prepare("INSERT INTO users (email, role, added_by) VALUES (?, ?, 'test')")
    .bind(email, role)
    .run();
}

async function createKey(token: string, name = "Claude"): Promise<Response> {
  return call(key, "/v1/admin/keys", { method: "POST", token, body: JSON.stringify({ name }) });
}

/** A new editor and a key of theirs. */
async function editorWithKey(
  email: string,
): Promise<{ token: string; apiKey: string; id: string }> {
  await addUser(email, "editor");
  const token = await tokenFor(email);
  const body = (await (await createKey(token)).json()) as { key: string; id: string };
  return { token, apiKey: body.key, id: body.id };
}

const bearer = (apiKey: string) => ({ authorization: `Bearer ${apiKey}` });
const putSubject = (apiKey: string, id: string) =>
  call(key, `/v1/admin/subjects/${id}`, {
    method: "PUT",
    headers: bearer(apiKey),
    body: JSON.stringify({ name: { uk: "Предмет" } }),
  });

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("creating and listing keys", () => {
  it("returns the key once and lists keys without the key or its hash", async () => {
    await addUser("list@example.com", "editor");
    const token = await tokenFor("list@example.com");
    const res = await createKey(token, "  My Claude  ");
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const created = (await res.json()) as { key: string; id: string; name: string; prefix: string };
    expect(created.key).toMatch(/^mlk_[A-Za-z0-9_-]{43}$/);
    expect(created.name).toBe("My Claude");
    expect(created.key.slice(4, 12)).toBe(created.prefix);

    const list = await call(key, "/v1/admin/keys", { token });
    const text = await list.text();
    expect(text).not.toContain(created.key);
    expect(text).not.toContain(await sha256Hex(created.key));
    const keys = JSON.parse(text) as Record<string, unknown>[];
    expect(keys).toHaveLength(1);
    expect(keys[0]).toEqual({
      id: created.id,
      name: "My Claude",
      prefix: created.prefix,
      createdAt: expect.any(String),
      lastUsedAt: null,
      revokedAt: null,
    });
  });

  it("stores only the hash of the key", async () => {
    const { apiKey, id } = await editorWithKey("hash@example.com");
    const row = await env.DB.prepare("SELECT * FROM api_keys WHERE id = ?").bind(id).first();
    expect(row?.hash).toBe(await sha256Hex(apiKey));
    expect(JSON.stringify(row)).not.toContain(apiKey);
  });

  it("refuses a bad name", async () => {
    await addUser("badname@example.com", "editor");
    const token = await tokenFor("badname@example.com");
    expect((await createKey(token, "   ")).status).toBe(400);
    expect((await createKey(token, "x".repeat(61))).status).toBe(400);
  });

  it("does not let a viewer create a key", async () => {
    await addUser("viewkey@example.com", "viewer");
    expect((await createKey(await tokenFor("viewkey@example.com"))).status).toBe(403);
  });

  it("does not let a key caller create or list keys", async () => {
    const { apiKey } = await editorWithKey("nested@example.com");
    const res = await call(key, "/v1/admin/keys", {
      method: "POST",
      headers: bearer(apiKey),
      body: JSON.stringify({ name: "more" }),
    });
    expect(res.status).toBe(403);
    expect((await call(key, "/v1/admin/keys", { headers: bearer(apiKey) })).status).toBe(403);
  });
});

describe("using a key", () => {
  it("lets an editor change content and logs who and which key", async () => {
    const { apiKey, id } = await editorWithKey("user@example.com");
    expect((await putSubject(apiKey, "k1")).status).toBe(200);
    const log = await env.DB.prepare(
      "SELECT actor, via_key FROM logs WHERE target = 'admin/subjects/k1'",
    ).first();
    expect(log).toEqual({ actor: "user@example.com", via_key: id });
    const all = await env.DB.prepare("SELECT * FROM logs").all();
    expect(JSON.stringify(all.results)).not.toContain(apiKey);

    const page = await call(key, "/v1/admin/logs", { token: await tokenFor("editor@example.com") });
    const { entries } = (await page.json()) as { entries: { target: string; viaKey: unknown }[] };
    expect(entries.find((e) => e.target === "admin/subjects/k1")?.viaKey).toBe(id);
  });

  it("sets last_used_at", async () => {
    const { apiKey, id } = await editorWithKey("used@example.com");
    await call(key, "/v1/admin/me", { headers: bearer(apiKey) });
    const row = await env.DB.prepare("SELECT last_used_at FROM api_keys WHERE id = ?")
      .bind(id)
      .first<{ last_used_at: string | null }>();
    expect(row?.last_used_at).not.toBeNull();
  });

  it("refuses revoked, unknown and malformed keys", async () => {
    const { token, apiKey, id } = await editorWithKey("revoke@example.com");
    const del = await call(key, `/v1/admin/keys/${id}`, { method: "DELETE", token });
    expect(del.status).toBe(200);
    expect((await putSubject(apiKey, "k2")).status).toBe(401);
    const unknown = `mlk_${"A".repeat(43)}`;
    expect((await putSubject(unknown, "k2")).status).toBe(401);
    expect((await putSubject("mlk_short", "k2")).status).toBe(401);
    expect((await putSubject("not-a-key", "k2")).status).toBe(401);
    expect(await env.DB.prepare("SELECT 1 FROM subjects WHERE id = 'k2'").first()).toBeNull();
  });

  it("logs a refused key by its prefix, never the key itself", async () => {
    const unknown = `mlk_Zz9refus${"B".repeat(35)}`;
    expect((await putSubject(unknown, "k6")).status).toBe(401);
    expect((await putSubject("garbage-token", "k6")).status).toBe(401);
    const { results } = await env.DB.prepare(
      "SELECT level, status, message FROM logs WHERE target = 'admin/subjects/k6' ORDER BY id",
    ).all<{ level: string; status: number; message: string }>();
    expect(results).toEqual([
      { level: "warn", status: 401, message: "refused API key Zz9refus" },
      { level: "warn", status: 401, message: "refused a bearer token that is not an API key" },
    ]);
    const all = await env.DB.prepare("SELECT * FROM logs").all();
    expect(JSON.stringify(all.results)).not.toContain(unknown);
    expect(JSON.stringify(all.results)).not.toContain("garbage-token");
  });

  it("does not let someone revoke another person's key", async () => {
    const victim = await editorWithKey("victim@example.com");
    const other = await editorWithKey("other@example.com");
    const res = await call(key, `/v1/admin/keys/${victim.id}`, {
      method: "DELETE",
      token: other.token,
    });
    expect(res.status).toBe(404);
    expect((await putSubject(victim.apiKey, "k3")).status).toBe(200);
  });

  it("refuses a key whose owner is no longer a user", async () => {
    const { apiKey } = await editorWithKey("gone@example.com");
    await env.DB.prepare("DELETE FROM users WHERE email = 'gone@example.com'").run();
    expect((await putSubject(apiKey, "k4")).status).toBe(403);
  });

  it("revokes a user's keys when the user is removed, so re-adding them does not revive a key", async () => {
    const { apiKey } = await editorWithKey("readded@example.com");
    const owner = await tokenFor("editor@example.com");
    const del = await call(key, "/v1/admin/users/readded%40example.com", {
      method: "DELETE",
      token: owner,
    });
    expect(del.status).toBe(200);
    await addUser("readded@example.com", "editor");
    expect((await putSubject(apiKey, "k5")).status).toBe(401);
  });
});

describe("key names", () => {
  it("trims and accepts 1 to 60 characters", () => {
    expect(parseKeyInput({ name: " a " })).toEqual({ ok: true, value: { name: "a" } });
    expect(parseKeyInput({ name: "x".repeat(60) }).ok).toBe(true);
    expect(parseKeyInput({ name: "x".repeat(61) }).ok).toBe(false);
    expect(parseKeyInput({ name: " " }).ok).toBe(false);
    expect(parseKeyInput({ name: 5 }).ok).toBe(false);
    expect(parseKeyInput(null).ok).toBe(false);
  });
});
