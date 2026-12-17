import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const ownerToken = await sign(key, validClaims());

let nextId = 1;

/** One JSON-RPC request to /mcp, as an MCP client sends it over Streamable HTTP. */
function mcp(token: string | null, method: string, params: Record<string, unknown> = {}) {
  return call(key, "/mcp", {
    method: "POST",
    token,
    headers: { accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
}

async function tool(token: string, name: string, args: Record<string, unknown> = {}) {
  const res = await mcp(token, "tools/call", { name, arguments: args });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  return { text: body.result.content[0]?.text ?? "", isError: body.result.isError === true };
}

describe("/mcp", () => {
  it("needs a valid Access token, like the admin", async () => {
    expect((await mcp(null, "tools/list")).status).toBe(401);
    const stranger = await sign(key, validClaims({ email: "stranger@example.com" }));
    expect((await mcp(stranger, "tools/list")).status).toBe(403);
  });

  it("answers 503 when Access is not configured", async () => {
    const res = await call(
      key,
      "/mcp",
      { method: "POST", token: ownerToken, body: "{}" },
      { ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "" },
    );
    expect(res.status).toBe(503);
  });

  it("answers GET with 405, so a client does not reconnect to an empty stream", async () => {
    const res = await call(key, "/mcp", {
      method: "GET",
      token: ownerToken,
      headers: { accept: "text/event-stream" },
    });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("initializes and lists the tools", async () => {
    const init = await mcp(ownerToken, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    expect(init.status).toBe(200);
    const body = (await init.json()) as { result: { serverInfo: { name: string } } };
    expect(body.result.serverInfo.name).toBe("medlib-admin");

    const list = (await (await mcp(ownerToken, "tools/list")).json()) as {
      result: { tools: { name: string }[] };
    };
    expect(list.result.tools.map((t) => t.name)).toEqual(
      expect.arrayContaining(["save_question", "set_subject_courses", "set_course_subjects"]),
    );
  });

  it("acts as the signed-in editor and logs the change like the admin", async () => {
    expect(await tool(ownerToken, "whoami")).toEqual({
      text: "editor@example.com: admin (owner)",
      isError: false,
    });
    expect(
      await tool(ownerToken, "save_subject", { id: "mcp-s", name: { uk: "Предмет" } }),
    ).toEqual({ text: "created subject mcp-s", isError: false });
    expect(
      await tool(ownerToken, "save_topic", {
        subject: "mcp-s",
        topic: "t1",
        title: { uk: "Тема" },
      }),
    ).toEqual({ text: "created topic mcp-s/t1", isError: false });
    const question = {
      subject: "mcp-s",
      topic: "t1",
      n: "1",
      q: "Питання?",
      o: ["Так", "Ні"],
      e: ["", ""],
      a: 0,
    };
    expect(await tool(ownerToken, "save_question", question)).toEqual({
      text: "created question mcp-s/t1/1",
      isError: false,
    });
    expect((await tool(ownerToken, "save_question", question)).isError).toBe(true);

    const topic = await call(key, "/v1/topics/mcp-s/t1");
    expect(((await topic.json()) as { questions: unknown[] }).questions).toHaveLength(1);
    const log = await env.DB.prepare(
      "SELECT actor, method, target, action FROM logs WHERE target = 'admin/questions/mcp-s/t1/1'",
    ).first();
    expect(log).toEqual({
      actor: "editor@example.com",
      method: "PUT",
      target: "admin/questions/mcp-s/t1/1",
      action: "created",
    });
  });

  it("keeps the caller's role: a viewer cannot save", async () => {
    await env.DB.prepare(
      "INSERT INTO users (email, role, added_by) VALUES ('look@example.com', 'viewer', 'test')",
    ).run();
    const viewer = await sign(key, validClaims({ email: "look@example.com" }));
    expect(await tool(viewer, "save_subject", { id: "nope", name: { uk: "Ні" } })).toEqual({
      text: "API error 403: your role cannot change content",
      isError: true,
    });
    expect(await env.DB.prepare("SELECT 1 FROM subjects WHERE id = 'nope'").first()).toBeNull();

    await tool(ownerToken, "save_subject", { id: "mcp-c", name: { uk: "Курсовий" } });
    const refused = { text: "API error 403: your role cannot change content", isError: true };
    expect(await tool(viewer, "set_subject_courses", { id: "mcp-c", courses: [1] })).toEqual(
      refused,
    );
    expect(await tool(viewer, "set_course_subjects", { course: 1, add: ["mcp-c"] })).toEqual(
      refused,
    );
    const stored = await call(key, "/v1/catalog");
    const { subjects } = (await stored.json()) as {
      subjects: { id: string; courses?: number[] }[];
    };
    expect(subjects.find((s) => s.id === "mcp-c")?.courses ?? []).toEqual([]);
  });
});
