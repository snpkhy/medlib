import {
  canEdit,
  canManageUsers,
  isId,
  isLogLevel,
  isMediaKey,
  isQuestionNumber,
  type LogAction,
  type LogChange,
  type Me,
  normalizeEmail,
  type Parsed,
  parseExam,
  parseKeyInput,
  parseLessonInput,
  parseQuestion,
  parseSubject,
  parseTopic,
  parseUser,
  type Role,
} from "@medlib/shared";
import { ACCESS_HEADER, type Editor, type LoadKeys, verifyAccessToken } from "./access";
import { after, before, diff, type Fields } from "./changes";
import * as content from "./content";
import { type Config, type Env, parseConfig, parseMeConfig } from "./env";
import * as keys from "./keys";
import { listLogs, writeLog } from "./logs";
import { serveImage, storeImage } from "./media";
import {
  getProgress,
  MAX_PROGRESS_BYTES,
  parseProgress,
  parseReset,
  putProgress,
  resetProgress,
} from "./progress";
import { verifyInitData } from "./telegram";
import * as users from "./users";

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

/** A lesson is long text: up to LESSON_MAX_CHARS per language, in two languages, as UTF-8. */
export const MAX_LESSON_BODY_BYTES = 1024 * 1024;

/** Reads a size-capped JSON body: the parsed value, or the error response to send. */
async function readBody<T>(
  request: Request,
  parse: (body: unknown) => Parsed<T>,
  maxBytes = MAX_BODY_BYTES,
): Promise<{ value: T } | { response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { response: error(413, "body too large") };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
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
  if (resource === "media" && parts.length === 2 && isMediaKey(subjectId)) {
    if (!env.MEDIA) return error(404, "image not found");
    return (await serveImage(env.MEDIA, subjectId)) ?? error(404, "image not found");
  }
  return error(404, "not found");
}

const ok = (): Response => json({ ok: true }, { headers: { "cache-control": "no-store" } });
const done = (found: boolean, what: string): Response =>
  found ? ok() : error(404, `${what} not found`);

/** Who is calling an admin route, after Access and the users table. */
interface Caller {
  email: string;
  role: Role;
  owner: boolean;
  /** The id of the API key the caller used; null for a Cloudflare Access sign-in. */
  viaKey: string | null;
}

const noStore = { headers: { "cache-control": "no-store" } };

/** What a change did, filled in by the route and written to the log. */
interface Note {
  action?: LogAction;
  changes?: LogChange[] | null;
  /** The log target when it is not the request path, e.g. the name a new image got. */
  target?: string;
}

/** Notes a save: created when there was no row before, otherwise the fields that changed. */
function saved(note: Note, old: Fields | null, next: Fields): Response {
  note.action = old ? "updated" : "created";
  note.changes = old ? diff(old, next) : null;
  return ok();
}

/** Notes a delete that found its row. */
function removed(note: Note, found: boolean, what: string): Response {
  if (found) note.action = "deleted";
  return done(found, what);
}

/**
 * `/v1/admin/...`: `me` names the caller; `users` is for admins; content routes take PUT to
 * create or update and DELETE to remove, for admins and editors.
 */
async function handleAdmin(
  request: Request,
  env: Env,
  parts: string[],
  caller: Caller,
  owner: string | null,
  note: Note,
): Promise<Response> {
  const { method } = request;
  if (parts[0] === "me" && parts.length === 1) {
    if (method !== "GET") return error(405, "method not allowed");
    const me: Me = { email: caller.email, role: caller.role, owner: caller.owner };
    return json(me, noStore);
  }
  if (parts[0] === "keys") return handleKeys(request, env, parts.slice(1), caller, note);
  if (parts[0] === "users") return handleUsers(request, env, parts.slice(1), caller, owner, note);
  if (parts[0] === "logs" && parts.length === 1) return handleLogs(request, env, caller);
  if (parts[0] === "media" && parts.length === 1) return handleUpload(request, env, caller, note);

  if (method !== "PUT" && method !== "DELETE") return error(405, "method not allowed");
  if (!canEdit(caller.role)) return error(403, "your role cannot change content");
  const [resource, a = "", b = "", c = "", ...rest] = parts;
  const db = env.DB;
  if (rest.length > 0) return error(404, "not found");

  if (resource === "subjects" && parts.length === 2 && isId(a)) {
    if (method === "DELETE") return removed(note, await content.deleteSubject(db, a), "subject");
    const input = await readBody(request, parseSubject);
    if ("response" in input) return input.response;
    const old = await before.subject(db, a);
    await content.putSubject(db, a, input.value, caller.email);
    return saved(note, old, after.subject(input.value));
  }

  if (resource === "topics" && parts.length === 3 && isId(a) && isId(b)) {
    if (method === "DELETE") return removed(note, await content.deleteTopic(db, a, b), "topic");
    const input = await readBody(request, parseTopic);
    if ("response" in input) return input.response;
    if (!(await content.subjectExists(db, a))) return error(404, "subject not found");
    const old = await before.topic(db, a, b);
    await content.putTopic(db, a, b, input.value, caller.email);
    return saved(note, old, after.topic(input.value));
  }

  if (resource === "questions" && parts.length === 4 && isId(a) && isId(b) && isQuestionNumber(c)) {
    if (method === "DELETE") {
      return removed(note, await content.deleteQuestion(db, a, b, c), "question");
    }
    const input = await readBody(request, parseQuestion);
    if ("response" in input) return input.response;
    if (!(await content.topicExists(db, a, b))) return error(404, "topic not found");
    const old = await before.question(db, a, b, c);
    await content.putQuestion(db, a, b, c, input.value, caller.email);
    return saved(note, old, after.question(input.value));
  }

  if (resource === "lessons" && parts.length === 3 && isId(a) && isId(b)) {
    if (method === "DELETE") return removed(note, await content.deleteLesson(db, a, b), "lesson");
    const input = await readBody(request, parseLessonInput, MAX_LESSON_BODY_BYTES);
    if ("response" in input) return input.response;
    if (!(await content.topicExists(db, a, b))) return error(404, "topic not found");
    const old = await before.lesson(db, a, b);
    await content.putLesson(db, a, b, input.value, caller.email);
    return saved(note, old, after.lesson(input.value));
  }

  if (resource === "exams" && parts.length === 2 && isId(a)) {
    if (method === "DELETE") return removed(note, await content.deleteExam(db, a), "exam");
    const input = await readBody(request, parseExam);
    if ("response" in input) return input.response;
    for (const id of input.value.subjects) {
      if (!(await content.subjectExists(db, id))) return error(400, `unknown subject "${id}"`);
    }
    const old = await before.exam(db, a);
    await content.putExam(db, a, input.value, caller.email);
    return saved(note, old, after.exam(input.value));
  }

  return error(404, "not found");
}

/** `POST /v1/admin/media`: an image for a lesson; the body is the file. For admins and editors. */
async function handleUpload(
  request: Request,
  env: Env,
  caller: Caller,
  note: Note,
): Promise<Response> {
  if (request.method !== "POST") return error(405, "method not allowed");
  if (!canEdit(caller.role)) return error(403, "your role cannot change content");
  if (!env.MEDIA) return error(503, "image storage is not configured");
  const stored = await storeImage(env.MEDIA, request);
  if (!stored.ok) return error(stored.status, stored.error);
  if (stored.created) note.action = "created";
  note.target = `admin/media/${stored.key}`;
  return json({ key: stored.key }, noStore);
}

const KEY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * `/v1/admin/keys` (GET lists the caller's keys, POST {name} makes one and returns it once) and
 * `/v1/admin/keys/<id>` (DELETE revokes it). For admins and editors, signed in through Access:
 * a key cannot make or see keys, so a leaked key cannot outlive its own revocation.
 */
async function handleKeys(
  request: Request,
  env: Env,
  parts: string[],
  caller: Caller,
  note: Note,
): Promise<Response> {
  const { method } = request;
  if (parts.length > 1) return error(404, "not found");
  if (caller.viaKey !== null) return error(403, "API keys are managed only after signing in");
  if (!canEdit(caller.role)) return error(403, "your role cannot use API keys");

  if (parts.length === 0) {
    if (method === "GET") return json(await keys.listKeys(env.DB, caller.email), noStore);
    if (method !== "POST") return error(405, "method not allowed");
    const input = await readBody(request, parseKeyInput);
    if ("response" in input) return input.response;
    const created = await keys.createKey(env.DB, caller.email, input.value.name);
    note.action = "created";
    note.target = `admin/keys/${created.id}`;
    return json(created, { status: 201, ...noStore });
  }

  if (method !== "DELETE") return error(405, "method not allowed");
  const [id = ""] = parts;
  const found = KEY_ID.test(id) && (await keys.revokeKey(env.DB, caller.email, id));
  return removed(note, found, "key");
}

/** `/v1/admin/users` (GET) and `/v1/admin/users/<email>` (PUT {role}, DELETE): admins only. */
async function handleUsers(
  request: Request,
  env: Env,
  parts: string[],
  caller: Caller,
  owner: string | null,
  note: Note,
): Promise<Response> {
  const { method } = request;
  if (parts.length > 1) return error(404, "not found");
  if (!canManageUsers(caller.role)) return error(403, "only admins manage users");

  if (parts.length === 0) {
    if (method !== "GET") return error(405, "method not allowed");
    return json({ owner, users: await users.listUsers(env.DB) }, noStore);
  }

  if (method !== "PUT" && method !== "DELETE") return error(405, "method not allowed");
  const email = normalizeEmail(parts[0]);
  if (!email) return error(400, "not an email address");
  // Nobody can lock themselves or the owner out.
  if (email === owner) return error(400, "the owner cannot be changed or removed");
  if (email === caller.email) return error(400, "you cannot change your own role");

  if (method === "DELETE") return removed(note, await users.deleteUser(env.DB, email), "user");
  const input = await readBody(request, parseUser);
  if ("response" in input) return input.response;
  const old = await before.user(env.DB, email);
  await users.putUser(env.DB, email, input.value.role, caller.email);
  return saved(note, old, after.user(input.value.role));
}

/**
 * `/v1/admin/logs?level=<info|warn|error>&before=<id>`: admins only, since entries name every
 * person and carry technical details of failures.
 */
async function handleLogs(request: Request, env: Env, caller: Caller): Promise<Response> {
  if (request.method !== "GET") return error(405, "method not allowed");
  if (!canManageUsers(caller.role)) return error(403, "only admins read the logs");
  const query = new URL(request.url).searchParams;
  const level = query.get("level");
  if (level !== null && !isLogLevel(level)) return error(400, "unknown log level");
  const beforeText = query.get("before");
  const before = beforeText === null ? null : Number(beforeText);
  if (before !== null && !(Number.isSafeInteger(before) && before > 0)) {
    return error(400, "before must be a positive whole number");
  }
  return json(await listLogs(env.DB, { level, before }), noStore);
}

/** The scheme of the Authorization header that carries Telegram init data: `tma <initData>`. */
const TMA_AUTH = /^tma (.+)$/i;

/** Answers a `/v1/me/*` request from a listed origin of the study app with CORS headers. */
function withCors(response: Response, request: Request, origins: string[]): Response {
  const copy = new Response(response.body, response);
  copy.headers.append("vary", "Origin");
  const origin = request.headers.get("origin");
  if (origin !== null && origins.includes(origin)) {
    copy.headers.set("access-control-allow-origin", origin);
    if (request.method === "OPTIONS") {
      copy.headers.set("access-control-allow-methods", "GET, PUT, DELETE");
      copy.headers.set("access-control-allow-headers", "authorization, content-type");
      copy.headers.set("access-control-max-age", "86400");
    }
  }
  return copy;
}

/**
 * `/v1/me/progress`: the saved progress of the Telegram user whose signed init data comes in
 * `Authorization: tma <initData>`. GET reads it, PUT replaces it, DELETE resets it
 * (body `{ resetAt }`, the time of the reset in ms; without a body, now).
 */
async function handleMe(
  request: Request,
  env: Env,
  botToken: string | null,
  parts: string[],
  now: number,
): Promise<Response> {
  if (!(parts.length === 1 && parts[0] === "progress")) return error(404, "not found");
  const { method } = request;
  if (method === "OPTIONS") return new Response(null, { status: 204 });
  if (method !== "GET" && method !== "PUT" && method !== "DELETE") {
    return error(405, "method not allowed");
  }
  if (!botToken) return error(503, "telegram sign-in is not configured");
  const initData = TMA_AUTH.exec(request.headers.get("authorization") ?? "")?.[1];
  const user = initData ? await verifyInitData(initData, botToken, now) : null;
  if (!user) return error(401, "unauthorized");

  if (method === "GET") return json(await getProgress(env.DB, user.id), noStore);
  if (method === "DELETE") {
    const reset = request.body ? await readBody(request, parseReset) : { value: undefined };
    if ("response" in reset) return reset.response;
    const resetAt = await resetProgress(env.DB, user.id, now, reset.value?.resetAt);
    return json({ ok: true, resetAt }, noStore);
  }
  const input = await readBody(request, parseProgress, MAX_PROGRESS_BYTES);
  if ("response" in input) return input.response;
  const updatedAt = await putProgress(env.DB, user.id, input.value, now);
  return json({ ok: true, updatedAt }, noStore);
}

/** The reason in an error response, for the log. */
async function reasonOf(response: Response): Promise<string | null> {
  try {
    const body = (await response.clone().json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

/** The request a log entry belongs to. */
interface Trace {
  requestId: string;
  started: number;
}

const traceOf = (request: Request): Trace => ({
  requestId: request.headers.get("cf-ray") ?? crypto.randomUUID(),
  started: Date.now(),
});

const sinceStart = (trace: Trace) => ({
  requestId: trace.requestId,
  durationMs: Date.now() - trace.started,
});

/** Changes are logged; reads are not, except when they fail on the server. */
async function logAdminResult(
  db: D1Database,
  request: Request,
  target: string,
  caller: Caller,
  response: Response,
  note: Note,
  trace: Trace,
): Promise<void> {
  const change = request.method !== "GET" && request.method !== "HEAD";
  const { status } = response;
  if (!change && status < 500) return;
  const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
  const message = status >= 400 ? await reasonOf(response) : null;
  await writeLog(db, {
    level,
    actor: caller.email,
    viaKey: caller.viaKey,
    method: request.method,
    target: note.target ?? target,
    status,
    message,
    ...sinceStart(trace),
    action: status < 400 ? (note.action ?? null) : null,
    changes: status < 400 ? (note.changes ?? null) : null,
  });
}

/** Every answer names its request, so that an editor can point a developer at a log entry. */
function tagged(response: Response, trace: Trace): Response {
  const copy = new Response(response.body, response);
  copy.headers.set("x-request-id", trace.requestId);
  return copy;
}

export interface Deps {
  loadKeys: LoadKeys;
  /** Seconds since the epoch. */
  now: () => number;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The person behind a request and how they proved it. */
interface Identity extends Editor {
  /** The id of the API key used; null for a Cloudflare Access sign-in. */
  viaKey: string | null;
}

const BEARER = /^Bearer (.*)$/i;

/**
 * The person behind an admin request, or the error response to send: the owner of an active API
 * key in `Authorization: Bearer mlk_...`, otherwise the Cloudflare Access sign-in.
 */
async function authenticate(
  request: Request,
  env: Env,
  config: Config,
  url: URL,
  deps: Deps,
): Promise<Identity | { response: Response; refused?: string }> {
  const bearer = BEARER.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer !== undefined) {
    const key = keys.isKeyFormat(bearer)
      ? await keys.findActiveKey(env.DB, await keys.hashKey(bearer))
      : null;
    if (key) return { email: key.owner, viaKey: key.id };
    // Name a refused key only by its public prefix, so the log never holds a usable secret.
    const refused = keys.isKeyFormat(bearer)
      ? `refused API key ${bearer.slice(4, 12)}`
      : "refused a bearer token that is not an API key";
    return { response: error(401, "unauthorized"), refused };
  }
  if (!config.access) {
    // Local development without Access: only on localhost, and only when the dev editor is set.
    if (config.devEditor && LOCAL_HOSTS.has(url.hostname)) {
      return { email: config.devEditor, viaKey: null };
    }
    return { response: error(503, "admin is not configured") };
  }
  const editor = await verifyAccessToken(
    request.headers.get(ACCESS_HEADER),
    config.access,
    deps.loadKeys,
    deps.now(),
  );
  return editor ? { email: editor.email, viaKey: null } : { response: error(401, "unauthorized") };
}

/** Signed in is not enough: the caller needs a role (OWNER_EMAIL or a row in `users`). */
async function authorize(db: D1Database, config: Config, editor: Identity): Promise<Caller | null> {
  const email = normalizeEmail(editor.email);
  if (!email) return null;
  const role = await users.roleOf(db, config.owner, email);
  return role ? { email, role, owner: email === config.owner, viaKey: editor.viaKey } : null;
}

export function createHandler(deps: Deps): ExportedHandler<Env> {
  return {
    async fetch(request, env): Promise<Response> {
      const url = new URL(request.url);
      const target = url.pathname.replace(/^\/v1\//, "");
      const trace = traceOf(request);
      try {
        return tagged(await route(request, env, url, target, trace), trace);
      } catch (err) {
        // The details go to the log, not to the caller; the caller gets the request id.
        const message = err instanceof Error ? err.message : String(err);
        const details = err instanceof Error ? (err.stack ?? `${err.name}: ${err.message}`) : null;
        await writeLog(env.DB, {
          level: "error",
          actor: null,
          method: request.method,
          target,
          status: 500,
          message,
          details,
          ...sinceStart(trace),
        });
        return tagged(
          json(
            { error: "something went wrong on the server", requestId: trace.requestId },
            { status: 500, ...noStore },
          ),
          trace,
        );
      }
    },
  };

  async function route(
    request: Request,
    env: Env,
    url: URL,
    target: string,
    trace: Trace,
  ): Promise<Response> {
    let parts: string[];
    try {
      parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    } catch {
      return error(400, "bad path");
    }

    if (url.pathname === "/health" && request.method === "GET") return new Response("ok");
    if (parts[0] !== "v1") return error(404, "not found");

    if (parts[1] === "admin") {
      const config = parseConfig(env);
      const editor = await authenticate(request, env, config, url, deps);
      if ("response" in editor) {
        if (editor.refused) {
          await writeLog(env.DB, {
            level: "warn",
            actor: null,
            method: request.method,
            target,
            status: 401,
            message: editor.refused,
            ...sinceStart(trace),
          });
        }
        return editor.response;
      }
      const caller = await authorize(env.DB, config, editor);
      if (!caller) {
        await writeLog(env.DB, {
          level: "warn",
          actor: editor.email,
          viaKey: editor.viaKey,
          method: request.method,
          target,
          status: 403,
          message: "signed in, but not a user of the admin",
          ...sinceStart(trace),
        });
        // Say which account it was, so the person can ask an admin to add exactly that one.
        return json(
          { error: "not a user of the admin", email: editor.email },
          { status: 403, ...noStore },
        );
      }
      const note: Note = {};
      const response = await handleAdmin(request, env, parts.slice(2), caller, config.owner, note);
      await logAdminResult(env.DB, request, target, caller, response, note, trace);
      return response;
    }
    if (parts[1] === "me") {
      const meConfig = parseMeConfig(env);
      const response = await handleMe(request, env, meConfig.botToken, parts.slice(2), deps.now());
      return withCors(response, request, meConfig.origins);
    }
    return handlePublic(request, env, parts.slice(1));
  }
}
