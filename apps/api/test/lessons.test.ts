import { env } from "cloudflare:workers";
import type { Catalog, LogPage, TopicData } from "@medlib/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const token = await sign(key, validClaims());

/** The smallest valid PNG: a 1×1 transparent pixel. */
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

const put = (path: string, body: unknown) =>
  call(key, path, { method: "PUT", token, body: JSON.stringify(body) });

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM lessons").run();
  await put("/v1/admin/subjects/les", { name: { uk: "Предмет" } });
  await put("/v1/admin/topics/les/t1", { num: "1", title: { uk: "Тема" } });
});

async function catalogTopic() {
  const catalog = (await (await call(key, "/v1/catalog")).json()) as Catalog;
  return catalog.subjects.find((s) => s.id === "les")?.topics.find((t) => t.id === "t1");
}

describe("lessons", () => {
  it("saves a lesson, shows it with the topic and flags the topic in the catalog", async () => {
    expect((await catalogTopic())?.lesson).toBeUndefined();
    expect((await put("/v1/admin/lessons/les/t1", { uk: "  # Вступ\n\nТекст.  " })).status).toBe(
      200,
    );
    const topic = (await (await call(key, "/v1/topics/les/t1")).json()) as TopicData;
    expect(topic.lesson).toEqual({ uk: "# Вступ\n\nТекст." });
    expect((await catalogTopic())?.lesson).toBe(true);

    await put("/v1/admin/lessons/les/t1", { uk: "Інший текст", en: "Other text" });
    const again = (await (await call(key, "/v1/topics/les/t1")).json()) as TopicData;
    expect(again.lesson).toEqual({ uk: "Інший текст", en: "Other text" });
  });

  it("removes a lesson, and removes it with its topic", async () => {
    await put("/v1/admin/lessons/les/t1", { uk: "Текст" });
    expect((await call(key, "/v1/admin/lessons/les/t1", { method: "DELETE", token })).status).toBe(
      200,
    );
    expect((await catalogTopic())?.lesson).toBeUndefined();
    expect((await call(key, "/v1/admin/lessons/les/t1", { method: "DELETE", token })).status).toBe(
      404,
    );

    await put("/v1/admin/lessons/les/t1", { uk: "Текст" });
    await call(key, "/v1/admin/topics/les/t1", { method: "DELETE", token });
    const row = await env.DB.prepare("SELECT 1 FROM lessons WHERE subject_id = 'les'").first();
    expect(row).toBeNull();
  });

  it("checks the body, the topic and the role", async () => {
    expect((await put("/v1/admin/lessons/les/t1", { uk: "   " })).status).toBe(400);
    expect((await put("/v1/admin/lessons/les/t1", { uk: 5 })).status).toBe(400);
    expect((await put("/v1/admin/lessons/les/t1", { uk: "x".repeat(100_001) })).status).toBe(400);
    expect((await put("/v1/admin/lessons/les/nope", { uk: "Текст" })).status).toBe(404);
    await env.DB.prepare(
      "INSERT OR REPLACE INTO users (email, role, added_by) VALUES ('look@example.com', 'viewer', 't')",
    ).run();
    const viewer = await sign(key, validClaims({ email: "look@example.com" }));
    const res = await call(key, "/v1/admin/lessons/les/t1", {
      method: "PUT",
      token: viewer,
      body: JSON.stringify({ uk: "Текст" }),
    });
    expect(res.status).toBe(403);
  });

  it("logs a lesson change by name, without copying the text", async () => {
    await env.DB.prepare("DELETE FROM logs").run();
    await put("/v1/admin/lessons/les/t1", { uk: "Перший" });
    await put("/v1/admin/lessons/les/t1", { uk: "Другий" });
    const page = (await (await call(key, "/v1/admin/logs", { token })).json()) as LogPage;
    expect(page.entries[0]).toMatchObject({
      target: "admin/lessons/les/t1",
      action: "updated",
      changes: [{ field: "lessonUk" }],
    });
    expect(page.entries[1]).toMatchObject({ action: "created" });
  });
});

describe("media", () => {
  const upload = (body: BodyInit, type: string, auth: string | null = token) =>
    call(key, "/v1/admin/media", {
      method: "POST",
      token: auth,
      body,
      headers: { "content-type": type },
    });

  it("stores an image under its hash and serves it to anyone", async () => {
    const res = await upload(PNG, "image/png");
    expect(res.status).toBe(200);
    const { key: name } = (await res.json()) as { key: string };
    expect(name).toMatch(/^[0-9a-f]{32}\.png$/);
    // The same file gets the same name.
    expect(((await (await upload(PNG, "image/png")).json()) as { key: string }).key).toBe(name);

    const image = await call(key, `/v1/media/${name}`);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(PNG);
  });

  it("refuses other types, lies about the type, big files and viewers", async () => {
    expect((await upload("<svg/>", "image/svg+xml")).status).toBe(415);
    expect((await upload(new TextEncoder().encode("not a png"), "image/png")).status).toBe(400);
    expect((await upload(new Uint8Array(2 * 1024 * 1024 + 1), "image/png")).status).toBe(413);
    await env.DB.prepare(
      "INSERT OR REPLACE INTO users (email, role, added_by) VALUES ('look@example.com', 'viewer', 't')",
    ).run();
    const viewer = await sign(key, validClaims({ email: "look@example.com" }));
    expect((await upload(PNG, "image/png", viewer)).status).toBe(403);
    expect((await call(key, "/v1/admin/media", { method: "PUT", token })).status).toBe(405);
  });

  it("answers 404 for unknown or malformed names", async () => {
    expect((await call(key, `/v1/media/${"0".repeat(32)}.png`)).status).toBe(404);
    expect((await call(key, "/v1/media/../secret")).status).toBe(404);
  });
});
