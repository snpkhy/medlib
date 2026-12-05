import {
  isId,
  isQuestionNumber,
  type Parsed,
  parseExam,
  parseQuestion,
  parseSubject,
  parseTopic,
} from "@medlib/shared";
import { ACCESS_HEADER, type Editor, type LoadKeys, verifyAccessToken } from "./access";
import * as content from "./content";
import { type Env, parseConfig } from "./env";

/** Public reads may be a minute stale; admin edits show up after that. */
const PUBLIC_CACHE = "public, max-age=60";

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { ...init, headers });
}

function error(status: number, message: string): Response {
  return json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

function publicJson(data: unknown): Response {
  return json(data, {
    headers: { "cache-control": PUBLIC_CACHE, "access-control-allow-origin": "*" },
  });
}

/** The largest shipped question is a few KB; a body far beyond that is a mistake or abuse. */
export const MAX_BODY_BYTES = 64 * 1024;

/** Reads a size-capped JSON body: the parsed value, or the error response to send. */
async function readBody<T>(
  request: Request,
  parse: (body: unknown) => Parsed<T>,
): Promise<{ value: T } | { response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return { response: error(413, "body too large") };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return { response: error(413, "body too large") };
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { response: error(400, "body must be valid JSON") };
  }
  const parsed = parse(body);
  return parsed.ok ? { value: parsed.value } : { response: error(400, parsed.error) };
}

/** `/v1/catalog` and `/v1/topics/<subject>/<topic>`: open to everyone, same shape as the app's files. */
async function handlePublic(request: Request, env: Env, parts: string[]): Promise<Response> {
  if (request.method !== "GET") return error(405, "method not allowed");
  const [resource, subjectId = "", topicId = "", ...rest] = parts;
  if (resource === "catalog" && parts.length === 1) {
    return publicJson(await content.getCatalog(env.DB));
  }
  if (resource === "topics" && rest.length === 0 && isId(subjectId) && isId(topicId)) {
    const topic = await content.getTopic(env.DB, subjectId, topicId);
    return topic ? publicJson(topic) : error(404, "topic not found");
  }
  return error(404, "not found");
}

const ok = (): Response => json({ ok: true }, { headers: { "cache-control": "no-store" } });
const done = (found: boolean, what: string): Response =>
  found ? ok() : error(404, `${what} not found`);

/**
 * `/v1/admin/...`: GET `me` names the editor, PUT creates or updates, DELETE removes. Only for
 * editors let in by Access.
 */
async function handleAdmin(
  request: Request,
  env: Env,
  parts: string[],
  editor: Editor,
): Promise<Response> {
  const { method } = request;
  if (parts[0] === "me" && parts.length === 1) {
    if (method !== "GET") return error(405, "method not allowed");
    return json({ email: editor.email }, { headers: { "cache-control": "no-store" } });
  }
  if (method !== "PUT" && method !== "DELETE") return error(405, "method not allowed");
  const [resource, a = "", b = "", c = "", ...rest] = parts;
  const db = env.DB;
  if (rest.length > 0) return error(404, "not found");

  if (resource === "subjects" && parts.length === 2 && isId(a)) {
    if (method === "DELETE") return done(await content.deleteSubject(db, a), "subject");
    const input = await readBody(request, parseSubject);
    if ("response" in input) return input.response;
    await content.putSubject(db, a, input.value, editor.email);
    return ok();
  }

  if (resource === "topics" && parts.length === 3 && isId(a) && isId(b)) {
    if (method === "DELETE") return done(await content.deleteTopic(db, a, b), "topic");
    const input = await readBody(request, parseTopic);
    if ("response" in input) return input.response;
    if (!(await content.subjectExists(db, a))) return error(404, "subject not found");
    await content.putTopic(db, a, b, input.value, editor.email);
    return ok();
  }

  if (resource === "questions" && parts.length === 4 && isId(a) && isId(b) && isQuestionNumber(c)) {
    if (method === "DELETE") return done(await content.deleteQuestion(db, a, b, c), "question");
    const input = await readBody(request, parseQuestion);
    if ("response" in input) return input.response;
    if (!(await content.topicExists(db, a, b))) return error(404, "topic not found");
    await content.putQuestion(db, a, b, c, input.value, editor.email);
    return ok();
  }

  if (resource === "exams" && parts.length === 2 && isId(a)) {
    if (method === "DELETE") return done(await content.deleteExam(db, a), "exam");
    const input = await readBody(request, parseExam);
    if ("response" in input) return input.response;
    for (const id of input.value.subjects) {
      if (!(await content.subjectExists(db, id))) return error(400, `unknown subject "${id}"`);
    }
    await content.putExam(db, a, input.value, editor.email);
    return ok();
  }

  return error(404, "not found");
}

export interface Deps {
  loadKeys: LoadKeys;
  /** Seconds since the epoch. */
  now: () => number;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The editor behind an admin request, or the error response to send. */
async function authenticate(
  request: Request,
  env: Env,
  url: URL,
  deps: Deps,
): Promise<Editor | { response: Response }> {
  const config = parseConfig(env);
  if (!config.access) {
    // Local development without Access: only on localhost, and only when the dev editor is set.
    if (config.devEditor && LOCAL_HOSTS.has(url.hostname)) return { email: config.devEditor };
    return { response: error(503, "admin is not configured") };
  }
  const editor = await verifyAccessToken(
    request.headers.get(ACCESS_HEADER),
    config.access,
    deps.loadKeys,
    deps.now(),
  );
  return editor ?? { response: error(401, "unauthorized") };
}

export function createHandler(deps: Deps): ExportedHandler<Env> {
  return {
    async fetch(request, env): Promise<Response> {
      const url = new URL(request.url);
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);

      if (url.pathname === "/health" && request.method === "GET") return new Response("ok");
      if (parts[0] !== "v1") return error(404, "not found");

      if (parts[1] === "admin") {
        const editor = await authenticate(request, env, url, deps);
        if ("response" in editor) return editor.response;
        return handleAdmin(request, env, parts.slice(2), editor);
      }
      return handlePublic(request, env, parts.slice(1));
    },
  };
}
