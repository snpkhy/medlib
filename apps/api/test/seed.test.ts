import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, makeKey } from "./helpers";

describe("seed from the app's static files", () => {
  it("makes the API return exactly the catalog and topics the app ships", async () => {
    await env.DB.batch(
      ["questions", "topics", "exams", "subjects"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
    );
    const statements = JSON.parse(env.TEST_SEED) as { sql: string; params: unknown[] }[];
    await env.DB.batch(statements.map((s) => env.DB.prepare(s.sql).bind(...s.params)));

    const key = await makeKey("k1");
    expect(await (await call(key, "/v1/catalog")).json()).toEqual(JSON.parse(env.TEST_CATALOG));
    expect(await (await call(key, "/v1/topics/anatomy/topic1")).json()).toEqual(
      JSON.parse(env.TEST_TOPIC),
    );
  });
});
