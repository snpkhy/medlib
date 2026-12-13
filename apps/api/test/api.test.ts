import { env } from "cloudflare:workers";
import type { Catalog } from "@medlib/shared";
import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES } from "../src/handler";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const token = await sign(key, validClaims());
const put = (path: string, body: unknown) =>
  call(key, path, { method: "PUT", token, body: JSON.stringify(body) });

const question = { q: "Питання?", o: ["A", "B", "C"], e: ["a", "b", "c"], a: 2 };

describe("routing", () => {
  it("answers /health and 404 elsewhere", async () => {
    expect(await (await call(key, "/health")).text()).toBe("ok");
    expect((await call(key, "/nope")).status).toBe(404);
    expect((await call(key, "/v1/topics/x")).status).toBe(404);
  });

  it("public reads are GET only, cacheable and open to any origin", async () => {
    const res = await call(key, "/v1/catalog");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect((await call(key, "/v1/catalog", { method: "POST" })).status).toBe(405);
  });
});

describe("admin access", () => {
  it("is closed when Access is not configured", async () => {
    const res = await call(
      key,
      "/v1/admin/subjects/s1",
      { method: "PUT", token, body: "{}" },
      { ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "" },
    );
    expect(res.status).toBe(503);
  });

  it("refuses requests without a valid token", async () => {
    const body = JSON.stringify({ name: { uk: "Х" } });
    expect((await call(key, "/v1/admin/subjects/s1", { method: "PUT", body })).status).toBe(401);
    const stranger = await sign(await makeKey("k1"), validClaims());
    const res = await call(key, "/v1/admin/subjects/s1", { method: "PUT", body, token: stranger });
    expect(res.status).toBe(401);
    expect(await env.DB.prepare("SELECT 1 FROM subjects WHERE id = 's1'").first()).toBeNull();
  });
});

describe("admin me", () => {
  it("names the editor from the Access token", async () => {
    const res = await call(key, "/v1/admin/me", { token });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ email: "editor@example.com", role: "admin", owner: true });
    expect((await call(key, "/v1/admin/me", { method: "PUT", token })).status).toBe(405);
  });
});

describe("local dev editor", () => {
  const noAccess = {
    ACCESS_TEAM_DOMAIN: "",
    ACCESS_AUD: "",
    DEV_EDITOR_EMAIL: "dev@example.com",
    OWNER_EMAIL: "dev@example.com",
  };

  it("lets the admin in on localhost without Access", async () => {
    const res = await call(key, "http://localhost:8788/v1/admin/me", {}, noAccess);
    expect(await res.json()).toEqual({ email: "dev@example.com", role: "admin", owner: true });
  });

  it("stays closed on any other host", async () => {
    const res = await call(key, "https://api.example.com/v1/admin/me", {}, noAccess);
    expect(res.status).toBe(503);
  });
});

describe("editing content", () => {
  it("builds a subject, topic and question that the public API returns", async () => {
    expect(
      (await put("/v1/admin/subjects/edit", { name: { uk: "Предмет", en: "Subject" } })).status,
    ).toBe(200);
    expect(
      (await put("/v1/admin/topics/edit/t1", { num: "1", title: { uk: "Тема" } })).status,
    ).toBe(200);
    expect((await put("/v1/admin/questions/edit/t1/1.1", question)).status).toBe(200);
    expect(
      (
        await put("/v1/admin/questions/edit/t1/1.2", {
          ...question,
          a: 0,
          en: { q: "Q?", o: ["a", "b", "c"], e: ["x", "y", "z"] },
        })
      ).status,
    ).toBe(200);

    const topic = await (await call(key, "/v1/topics/edit/t1")).json();
    expect(topic).toEqual({
      id: "t1",
      subjectId: "edit",
      num: "1",
      title: { uk: "Тема" },
      questions: [
        { id: "edit/t1/1.1", n: "1.1", ...question },
        {
          id: "edit/t1/1.2",
          n: "1.2",
          ...question,
          a: 0,
          en: { q: "Q?", o: ["a", "b", "c"], e: ["x", "y", "z"] },
        },
      ],
    });

    const row = await env.DB.prepare(
      "SELECT updated_by FROM questions WHERE n = '1.1' AND subject_id = 'edit'",
    ).first<{ updated_by: string }>();
    expect(row?.updated_by).toBe("editor@example.com");
  });

  it("updates in place and keeps the order", async () => {
    await put("/v1/admin/subjects/order", { name: { uk: "П" } });
    await put("/v1/admin/topics/order/t", { title: { uk: "Т" } });
    await put("/v1/admin/questions/order/t/1", question);
    await put("/v1/admin/questions/order/t/2", question);
    await put("/v1/admin/questions/order/t/1", { ...question, q: "Змінене?" });
    const topic = (await (await call(key, "/v1/topics/order/t")).json()) as {
      questions: { n: string; q: string }[];
    };
    expect(topic.questions.map((q) => [q.n, q.q])).toEqual([
      ["1", "Змінене?"],
      ["2", "Питання?"],
    ]);
  });

  it("refuses children of missing parents and invalid bodies", async () => {
    expect((await put("/v1/admin/topics/missing/t", { title: { uk: "Т" } })).status).toBe(404);
    expect((await put("/v1/admin/questions/missing/t/1", question)).status).toBe(404);
    expect((await put("/v1/admin/subjects/bad", { name: "Анатомія" })).status).toBe(400);
    const res = await call(key, "/v1/admin/subjects/bad", { method: "PUT", token, body: "{" });
    expect(res.status).toBe(400);
    expect(
      (await put("/v1/admin/exams/e", { name: { uk: "К" }, subjects: ["missing"] })).status,
    ).toBe(400);
  });

  it("refuses a body over the size limit", async () => {
    const huge = { name: { uk: "П".repeat(MAX_BODY_BYTES) } };
    expect((await put("/v1/admin/subjects/huge", huge)).status).toBe(413);
    expect(await env.DB.prepare("SELECT 1 FROM subjects WHERE id = 'huge'").first()).toBeNull();
  });

  it("deleting a subject removes its topics and questions", async () => {
    await put("/v1/admin/subjects/gone", { name: { uk: "П" } });
    await put("/v1/admin/topics/gone/t", { title: { uk: "Т" } });
    await put("/v1/admin/questions/gone/t/1", question);
    expect((await call(key, "/v1/admin/subjects/gone", { method: "DELETE", token })).status).toBe(
      200,
    );
    expect((await call(key, "/v1/topics/gone/t")).status).toBe(404);
    const left = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM questions WHERE subject_id = 'gone'",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
    expect((await call(key, "/v1/admin/subjects/gone", { method: "DELETE", token })).status).toBe(
      404,
    );
  });

  it("saves exams with known subjects", async () => {
    await put("/v1/admin/subjects/ex", { name: { uk: "П" } });
    expect(
      (await put("/v1/admin/exams/krok", { name: { uk: "КРОК" }, subjects: ["ex"] })).status,
    ).toBe(200);
    const catalog = (await (await call(key, "/v1/catalog")).json()) as { exams: unknown[] };
    expect(catalog.exams).toContainEqual({ id: "krok", name: { uk: "КРОК" }, subjects: ["ex"] });
  });

  it("saves the courses of a subject, and the catalog lists them", async () => {
    await put("/v1/admin/subjects/crs", { name: { uk: "П" } });
    expect((await put("/v1/admin/subjects/crs/courses", { courses: [2, 1] })).status).toBe(200);
    const subjectsOf = async () =>
      ((await (await call(key, "/v1/catalog")).json()) as Catalog).subjects;
    expect((await subjectsOf()).find((s) => s.id === "crs")?.courses).toEqual([1, 2]);

    expect((await put("/v1/admin/subjects/crs/courses", { courses: [3] })).status).toBe(200);
    expect((await subjectsOf()).find((s) => s.id === "crs")?.courses).toEqual([3]);

    // A subject on no course has no list, as in the app's static files.
    expect((await put("/v1/admin/subjects/crs/courses", { courses: [] })).status).toBe(200);
    expect((await subjectsOf()).find((s) => s.id === "crs")).not.toHaveProperty("courses");
  });

  it("refuses bad courses, a missing subject and other methods", async () => {
    await put("/v1/admin/subjects/crsbad", { name: { uk: "П" } });
    expect((await put("/v1/admin/subjects/crsbad/courses", { courses: [7] })).status).toBe(400);
    expect((await put("/v1/admin/subjects/crsbad/courses", { courses: [1, 1] })).status).toBe(400);
    expect((await put("/v1/admin/subjects/nope/courses", { courses: [1] })).status).toBe(404);
    const del = await call(key, "/v1/admin/subjects/crsbad/courses", { method: "DELETE", token });
    expect(del.status).toBe(405);
  });

  it("deleting a subject removes its courses", async () => {
    await put("/v1/admin/subjects/crsgone", { name: { uk: "П" } });
    await put("/v1/admin/subjects/crsgone/courses", { courses: [1] });
    await call(key, "/v1/admin/subjects/crsgone", { method: "DELETE", token });
    const left = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM subject_courses WHERE subject_id = 'crsgone'",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
