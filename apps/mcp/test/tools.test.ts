import type { Catalog, TopicData } from "@medlib/shared";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createClient, type Fetch } from "../src/client";
import { createServer } from "../src/server";

const API = "https://api.test";

const catalog: Catalog = {
  subjects: [
    {
      id: "anatomy",
      name: { uk: "Анатомія" },
      courses: [1, 2],
      topics: [{ id: "topic1", num: "1", title: { uk: "Кістки", en: "Bones" }, ns: ["1"] }],
    },
  ],
  exams: [],
};

const topic: TopicData = {
  id: "topic1",
  subjectId: "anatomy",
  num: "1",
  title: { uk: "Кістки" },
  questions: [
    {
      id: "anatomy/topic1/1",
      n: "1",
      q: "Питання",
      o: ["А", "Б"],
      e: ["", ""],
      a: 0,
      en: { q: "Question", o: ["A", "B"], e: ["", ""] },
    },
  ],
};

interface Sent {
  method: string;
  url: string;
  headers: Record<string, string>;
  redirect: RequestInit["redirect"];
  body: unknown;
}

/** A fake API: serves the catalog and topic1, records every request, answers writes with ok. */
function fakeApi(sent: Sent[], status = 200): Fetch {
  return async (url, init) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    sent.push({
      method: init.method ?? "GET",
      url,
      headers: init.headers as Record<string, string>,
      redirect: init.redirect,
      body,
    });
    const reply = (data: unknown, code = 200) =>
      new Response(JSON.stringify(data), { status: code });
    if (status !== 200) return reply({ error: "your role cannot change content" }, status);
    if (url === `${API}/v1/catalog`) return reply(catalog);
    if (url === `${API}/v1/topics/anatomy/topic1`) return reply(topic);
    if (url === `${API}/v1/topics/anatomy/big`) {
      const questions = Array.from({ length: 45 }, (_, i) => ({
        ...topic.questions[0],
        id: `anatomy/big/${i + 1}`,
        n: String(i + 1),
      }));
      return reply({ ...topic, id: "big", lesson: { uk: "Урок" }, questions });
    }
    if (url.startsWith(`${API}/v1/topics/`)) return reply({ error: "topic not found" }, 404);
    if (url === `${API}/v1/admin/me`)
      return reply({ email: "bot@example.com", role: "editor", owner: false });
    return reply({ ok: true });
  };
}

async function connect(fetchFn: Fetch, token = true): Promise<Client> {
  const api = createClient(
    { apiUrl: API, token: token ? { id: "id.access", secret: "s3cret" } : null },
    fetchFn,
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer(api).connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return client;
}

async function callTool(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { type: string; text: string }[];
  return { text: first?.text ?? "", isError: result.isError === true };
}

const newQuestion = {
  subject: "anatomy",
  topic: "topic1",
  n: "2",
  q: "Скільки кісток у людини?",
  o: ["206", "300"],
  e: ["", ""],
  a: 0,
};

describe("MCP tools", () => {
  let sent: Sent[];
  beforeEach(() => {
    sent = [];
  });

  it("lists the tools", async () => {
    const client = await connect(fakeApi(sent));
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "delete_question",
      "get_topic",
      "list_catalog",
      "save_exam",
      "save_question",
      "save_subject",
      "save_topic",
      "whoami",
    ]);
  });

  it("tells the model not to invent content", async () => {
    const client = await connect(fakeApi(sent));
    expect(client.getInstructions()).toMatch(/Never invent questions/);
  });

  it("sends the service token on every request and never follows redirects", async () => {
    const client = await connect(fakeApi(sent));
    await callTool(client, "whoami");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.headers).toMatchObject({
      "CF-Access-Client-Id": "id.access",
      "CF-Access-Client-Secret": "s3cret",
    });
    expect(sent[0]?.redirect).toBe("manual");
  });

  it("sends no Access headers to a local API", async () => {
    const client = await connect(fakeApi(sent), false);
    await callTool(client, "list_catalog");
    expect(Object.keys(sent[0]?.headers ?? {})).toEqual(["accept"]);
  });

  it("whoami names the account and role", async () => {
    const client = await connect(fakeApi(sent));
    expect(await callTool(client, "whoami")).toEqual({
      text: "bot@example.com: editor",
      isError: false,
    });
  });

  it("creates a new question with the body the API expects", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", newQuestion);
    expect(result).toEqual({ text: "created question anatomy/topic1/2", isError: false });
    const put = sent.find((s) => s.method === "PUT");
    expect(put).toEqual({
      method: "PUT",
      redirect: "manual",
      url: `${API}/v1/admin/questions/anatomy/topic1/2`,
      headers: expect.objectContaining({ "content-type": "application/json" }),
      body: {
        q: "Скільки кісток у людини?",
        o: ["206", "300"],
        e: ["", ""],
        a: 0,
        en: null,
        position: null,
      },
    });
  });

  it("refuses to overwrite an existing question without replace", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", { ...newQuestion, n: "1" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/already exists; pass replace: true/);
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
  });

  it("replaces an existing question with replace: true", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", {
      ...newQuestion,
      n: "1",
      replace: true,
    });
    expect(result).toEqual({ text: "replaced question anatomy/topic1/1", isError: false });
  });

  it("rejects an invalid question before calling the API", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", { ...newQuestion, a: 5 });
    expect(result).toEqual({
      text: "a must be the index of the correct option, 0…1",
      isError: true,
    });
    expect(sent).toEqual([]);
  });

  it("rejects a bad id before calling the API", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "get_topic", { subject: "../admin", topic: "x" });
    expect(result.isError).toBe(true);
    expect(sent).toEqual([]);
  });

  it("reports a missing topic", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", { ...newQuestion, topic: "nope" });
    expect(result).toEqual({ text: "API error 404: topic anatomy/nope not found", isError: true });
  });

  it("passes on the reason of an API error", async () => {
    const client = await connect(fakeApi(sent, 403));
    expect(
      await callTool(client, "delete_question", { subject: "anatomy", topic: "topic1", n: "1" }),
    ).toEqual({ text: "API error 403: your role cannot change content", isError: true });
  });

  it("explains an Access login redirect", async () => {
    const client = await connect(async () => new Response(null, { status: 302 }));
    const result = await callTool(client, "whoami");
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/service token/);
  });

  it("refuses an exam over an unknown subject", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_exam", {
      id: "krok1",
      name: { uk: "КРОК 1" },
      subjects: ["anatomy", "physiology"],
    });
    expect(result).toEqual({ text: "unknown subjects: physiology", isError: true });
  });

  it("creates a topic in an existing subject", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_topic", {
      subject: "anatomy",
      topic: "topic2",
      num: "2",
      title: { uk: "М'язи" },
    });
    expect(result).toEqual({ text: "created topic anatomy/topic2", isError: false });
    expect(sent.at(-1)?.body).toEqual({ num: "2", title: { uk: "М'язи" }, position: null });
  });

  describe("replace keeps what the call leaves out", () => {
    const put = () => sent.find((s) => s.method === "PUT")?.body as Record<string, unknown>;

    it("keeps the stored English version of a question", async () => {
      const client = await connect(fakeApi(sent));
      await callTool(client, "save_question", { ...newQuestion, n: "1", replace: true });
      expect(put().en).toEqual({ q: "Question", o: ["A", "B"], e: ["", ""] });
    });

    it("removes the English version when en is null", async () => {
      const client = await connect(fakeApi(sent));
      await callTool(client, "save_question", { ...newQuestion, n: "1", en: null, replace: true });
      expect(put().en).toBeNull();
    });

    it("refuses to keep an English version with another number of options", async () => {
      const client = await connect(fakeApi(sent));
      const result = await callTool(client, "save_question", {
        ...newQuestion,
        n: "1",
        o: ["206", "300", "212"],
        e: ["", "", ""],
        replace: true,
      });
      expect(result.isError).toBe(true);
      expect(result.text).toMatch(/has 2 options and the new one has 3: pass en, or en: null/);
      expect(put()).toBeUndefined();
    });

    it("keeps the number and English title of a topic", async () => {
      const client = await connect(fakeApi(sent));
      const result = await callTool(client, "save_topic", {
        subject: "anatomy",
        topic: "topic1",
        title: { uk: "Кістки скелета" },
        replace: true,
      });
      expect(result).toEqual({ text: "replaced topic anatomy/topic1", isError: false });
      expect(put()).toEqual({
        num: "1",
        title: { uk: "Кістки скелета", en: "Bones" },
        position: null,
      });
    });

    it("removes a topic number and English title given as null", async () => {
      const client = await connect(fakeApi(sent));
      await callTool(client, "save_topic", {
        subject: "anatomy",
        topic: "topic1",
        num: null,
        title: { uk: "Кістки", en: null },
        replace: true,
      });
      expect(put()).toEqual({ num: null, title: { uk: "Кістки" }, position: null });
    });
  });

  it("lists the courses of each subject", async () => {
    const client = await connect(fakeApi(sent));
    const { text } = await callTool(client, "list_catalog");
    expect((JSON.parse(text) as Catalog).subjects[0]?.courses).toEqual([1, 2]);
  });

  it("saves the courses of a new subject after the subject", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_subject", {
      id: "biology",
      name: { uk: "Біологія" },
      courses: [2, 1],
    });
    expect(result).toEqual({ text: "created subject biology", isError: false });
    const puts = sent.filter((s) => s.method === "PUT");
    expect(puts.map((s) => [s.url, s.body])).toEqual([
      [`${API}/v1/admin/subjects/biology`, { name: { uk: "Біологія" }, position: null }],
      [`${API}/v1/admin/subjects/biology/courses`, { courses: [1, 2] }],
    ]);
  });

  it("keeps the stored courses when a replace leaves them out", async () => {
    const client = await connect(fakeApi(sent));
    await callTool(client, "save_subject", {
      id: "anatomy",
      name: { uk: "Анатомія людини" },
      replace: true,
    });
    expect(sent.some((s) => s.url.endsWith("/courses"))).toBe(false);
  });

  it("refuses a course outside 1–6 before calling the API", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_subject", {
      id: "biology",
      name: { uk: "Біологія" },
      courses: [7],
    });
    expect(result.isError).toBe(true);
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
  });

  it("refuses an argument it does not know, so a typo is not lost", async () => {
    const client = await connect(fakeApi(sent));
    const result = await callTool(client, "save_question", { ...newQuestion, explanation: "x" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/explanation/);
    expect(sent).toEqual([]);
  });

  it("returns a topic as compact JSON, a page of questions at a time", async () => {
    const client = await connect(fakeApi(sent));
    const first = await callTool(client, "get_topic", { subject: "anatomy", topic: "big" });
    expect(first.text).not.toMatch(/\n/);
    const page1 = JSON.parse(first.text);
    expect(page1).toMatchObject({
      id: "big",
      lesson: { uk: "Урок" },
      total: 45,
      from: 0,
      next: 20,
    });
    expect(page1.questions).toHaveLength(20);

    const last = JSON.parse(
      (await callTool(client, "get_topic", { subject: "anatomy", topic: "big", from: 40 })).text,
    );
    expect(last).toMatchObject({ total: 45, from: 40 });
    expect(last).not.toHaveProperty("next");
    expect(last).not.toHaveProperty("lesson");
    expect(last.questions.map((q: { n: string }) => q.n)).toEqual(["41", "42", "43", "44", "45"]);
  });

  it("says where it looked when the API cannot be reached", async () => {
    const client = await connect(async () => {
      throw new TypeError("fetch failed", { cause: new Error("connect ECONNREFUSED") });
    });
    expect(await callTool(client, "whoami")).toEqual({
      text:
        "API error 503: could not reach the API at https://api.test (connect ECONNREFUSED). " +
        "Is it running, and is MEDLIB_API_URL right?",
      isError: true,
    });
  });

  it("names the error code when Node gives no message", async () => {
    const refused = Object.assign(new Error(""), { code: "ECONNREFUSED" });
    const client = await connect(async () => {
      throw new TypeError("fetch failed", { cause: new AggregateError([refused], "") });
    });
    expect((await callTool(client, "whoami")).text).toMatch(/\(ECONNREFUSED\)/);
  });
});
