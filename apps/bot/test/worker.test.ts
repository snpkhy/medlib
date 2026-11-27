import { SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("worker routing", () => {
  it("GET /health → 200 ok", async () => {
    const res = await SELF.fetch("https://bot.test/health");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("unknown path → 404", async () => {
    const res = await SELF.fetch("https://bot.test/nope");
    expect(res.status).toBe(404);
  });

  it("POST /webhook without secret → 401", async () => {
    const res = await SELF.fetch("https://bot.test/webhook", {
      method: "POST",
      body: JSON.stringify({ update_id: 1 }),
    });
    expect(res.status).toBe(401);
  });

  it("POST /webhook with wrong secret → 401", async () => {
    const res = await SELF.fetch("https://bot.test/webhook", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": "wrong" },
      body: JSON.stringify({ update_id: 1 }),
    });
    expect(res.status).toBe(401);
  });

  it("POST /webhook with correct secret and an ignorable update → 200", async () => {
    const res = await SELF.fetch("https://bot.test/webhook", {
      method: "POST",
      headers: {
        "X-Telegram-Bot-Api-Secret-Token": "test-secret",
        "content-type": "application/json",
      },
      body: JSON.stringify({ update_id: 1 }),
    });
    expect(res.status).toBe(200);
  });
});

describe("migrations", () => {
  it("seeds subjects", async () => {
    const row = await env.DB.prepare("SELECT name FROM subjects WHERE slug = ?")
      .bind("anatomy")
      .first<{ name: string }>();
    expect(row?.name).toBe("Анатомія");
  });

  it("FTS table supports insert and delete by rowid", async () => {
    await env.DB.prepare(
      "INSERT INTO materials_fts (rowid, title, caption, tags, subject_name) VALUES (1, 'Лекція 1', '', '', 'Анатомія')",
    ).run();
    const hit = await env.DB.prepare("SELECT rowid FROM materials_fts WHERE materials_fts MATCH ?")
      .bind("анат*")
      .first<{ rowid: number }>();
    expect(hit?.rowid).toBe(1);
    await env.DB.prepare("DELETE FROM materials_fts WHERE rowid = 1").run();
  });
});
