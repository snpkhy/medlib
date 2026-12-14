import { describe, expect, it } from "vitest";
import { ApiError, createApi, mediaPath, targetPath } from "../src/lib/api";

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(response: () => Response) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const ok = () => Response.json({ ok: true });

describe("targetPath", () => {
  it("builds admin paths for each kind", () => {
    expect(targetPath({ kind: "subjects", subjectId: "anatomy" })).toBe(
      "/v1/admin/subjects/anatomy",
    );
    expect(targetPath({ kind: "questions", subjectId: "a", topicId: "t", n: "1.2" })).toBe(
      "/v1/admin/questions/a/t/1.2",
    );
    expect(targetPath({ kind: "exams", examId: "krok1" })).toBe("/v1/admin/exams/krok1");
    expect(targetPath({ kind: "courses", subjectId: "anatomy" })).toBe(
      "/v1/admin/subjects/anatomy/courses",
    );
  });
});

describe("createApi", () => {
  it("saves with PUT and a JSON body, never from cache and without following redirects", async () => {
    const { fn, calls } = fakeFetch(ok);
    await createApi(fn).save({ kind: "topics", subjectId: "a", topicId: "t" }, { num: "1" });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe("/v1/admin/topics/a/t");
    expect(call?.init).toMatchObject({
      method: "PUT",
      body: '{"num":"1"}',
      cache: "no-store",
      redirect: "manual",
    });
  });

  it("removes with DELETE", async () => {
    const { fn, calls } = fakeFetch(ok);
    await createApi(fn).remove({ kind: "exams", examId: "x" });
    expect(calls[0]?.init.method).toBe("DELETE");
  });

  it("reads the topic from the public route", async () => {
    const { fn, calls } = fakeFetch(() => Response.json({ id: "t" }));
    expect(await createApi(fn).topic("a", "t")).toEqual({ id: "t" });
    expect(calls[0]?.url).toBe("/v1/topics/a/t");
  });

  it("turns an error body into an ApiError", async () => {
    const { fn } = fakeFetch(() => Response.json({ error: "topic not found" }, { status: 404 }));
    const err = await createApi(fn)
      .save({ kind: "questions", subjectId: "a", topicId: "t", n: "1" }, {})
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, message: "topic not found" });
  });

  it("keeps the account email of a 403", async () => {
    const { fn } = fakeFetch(() =>
      Response.json({ error: "not a user of the admin", email: "a@gmail.com" }, { status: 403 }),
    );
    await expect(createApi(fn).me()).rejects.toMatchObject({ status: 403, email: "a@gmail.com" });
  });

  it("manages users by email", async () => {
    const { fn, calls } = fakeFetch(ok);
    await createApi(fn).saveUser("a+b@gmail.com", "viewer");
    expect(calls[0]?.url).toBe("/v1/admin/users/a%2Bb%40gmail.com");
    expect(calls[0]?.init).toMatchObject({ method: "PUT", body: '{"role":"viewer"}' });
  });

  it("reports an ended Access session as status 0", async () => {
    const { fn } = fakeFetch(() => new Response(null, { status: 302 }));
    await expect(createApi(fn).me()).rejects.toMatchObject({ status: 0 });
  });
});

describe("lessons and images", () => {
  it("saves a lesson at its own path", () => {
    expect(targetPath({ kind: "lessons", subjectId: "a", topicId: "t" })).toBe(
      "/v1/admin/lessons/a/t",
    );
  });

  it("uploads an image with its own type and returns its name", async () => {
    const { fn, calls } = fakeFetch(() => Response.json({ key: `${"a".repeat(32)}.png` }));
    const file = new Blob([new Uint8Array([1, 2])], { type: "image/png" });
    expect(await createApi(fn).upload(file)).toBe(`${"a".repeat(32)}.png`);
    expect(calls[0]?.url).toBe("/v1/admin/media");
    expect(calls[0]?.init).toMatchObject({
      method: "POST",
      headers: { "content-type": "image/png" },
    });
    expect(mediaPath("x.png")).toBe("/v1/media/x.png");
  });
});
