/** Parses admin request bodies and path ids into typed values; shared by the API and the admin. */
import type { LocalText, QuestionText } from "./content";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** Question numbers as in the curriculum: "12", "1.1", "22a.3". */
const NUMBER = /^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$/;

export function isId(value: string): boolean {
  return ID.test(value);
}

export function isQuestionNumber(value: string): boolean {
  return NUMBER.test(value);
}

function fail<T>(error: string): Parsed<T> {
  return { ok: false, error };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function localText(value: unknown, field: string): Parsed<LocalText> {
  if (!isRecord(value)) return fail(`${field} must be an object {uk, en?}`);
  const uk = text(value.uk);
  if (!uk) return fail(`${field}.uk is required`);
  if (value.en === undefined || value.en === null || value.en === "") {
    return { ok: true, value: { uk } };
  }
  const en = text(value.en);
  if (!en) return fail(`${field}.en must be a string`);
  return { ok: true, value: { uk, en } };
}

function position(value: unknown): Parsed<number | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    return fail("position must be a whole number ≥ 0");
  }
  return { ok: true, value: value as number };
}

export interface SubjectInput {
  name: LocalText;
  /** null keeps the current place, or puts a new row last. */
  position: number | null;
}

export function parseSubject(body: unknown): Parsed<SubjectInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const name = localText(body.name, "name");
  if (!name.ok) return name;
  const pos = position(body.position);
  if (!pos.ok) return pos;
  return { ok: true, value: { name: name.value, position: pos.value } };
}

export interface TopicInput {
  num: string | null;
  title: LocalText;
  position: number | null;
}

export function parseTopic(body: unknown): Parsed<TopicInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const title = localText(body.title, "title");
  if (!title.ok) return title;
  let num: string | null = null;
  if (body.num !== undefined && body.num !== null && body.num !== "") {
    num = text(body.num);
    if (!num || num.length > 16) return fail("num must be a short string");
  }
  const pos = position(body.position);
  if (!pos.ok) return pos;
  return { ok: true, value: { num, title: title.value, position: pos.value } };
}

function questionText(value: unknown, field: string): Parsed<QuestionText> {
  if (!isRecord(value)) return fail(`${field} must be an object {q, o, e}`);
  const q = text(value.q);
  if (!q) return fail(`${field}.q is required`);
  const { o, e } = value;
  if (!Array.isArray(o) || o.length < 2) return fail(`${field}.o needs at least 2 options`);
  const options = o.map(text);
  if (options.some((x) => x === null)) return fail(`${field}.o options must be non-empty strings`);
  if (!Array.isArray(e) || e.length !== o.length) {
    return fail(`${field}.e needs one explanation per option`);
  }
  if (e.some((x) => typeof x !== "string")) return fail(`${field}.e explanations must be strings`);
  return {
    ok: true,
    value: { q, o: options as string[], e: (e as string[]).map((x) => x.trim()) },
  };
}

export interface QuestionInput {
  text: QuestionText;
  /** Index of the correct option. */
  a: number;
  en: QuestionText | null;
  position: number | null;
}

export function parseQuestion(body: unknown): Parsed<QuestionInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const main = questionText(body, "question");
  if (!main.ok) return main;
  const count = main.value.o.length;
  if (!Number.isSafeInteger(body.a) || (body.a as number) < 0 || (body.a as number) >= count) {
    return fail(`a must be the index of the correct option, 0…${count - 1}`);
  }
  let en: QuestionText | null = null;
  if (body.en !== undefined && body.en !== null) {
    const parsed = questionText(body.en, "en");
    if (!parsed.ok) return parsed;
    if (parsed.value.o.length !== count) return fail("en must have as many options as uk");
    en = parsed.value;
  }
  const pos = position(body.position);
  if (!pos.ok) return pos;
  return {
    ok: true,
    value: { text: main.value, a: body.a as number, en, position: pos.value },
  };
}

export interface ExamInput {
  name: LocalText;
  subjects: string[];
  position: number | null;
}

export function parseExam(body: unknown): Parsed<ExamInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const name = localText(body.name, "name");
  if (!name.ok) return name;
  const { subjects } = body;
  if (!Array.isArray(subjects) || subjects.some((s) => typeof s !== "string" || !isId(s))) {
    return fail("subjects must be a list of subject ids");
  }
  const pos = position(body.position);
  if (!pos.ok) return pos;
  return {
    ok: true,
    value: { name: name.value, subjects: [...new Set(subjects as string[])], position: pos.value },
  };
}

// Admin users and roles

/** Roles in the admin, from most to least powerful. */
export const ROLES = ["admin", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Admins and editors change content; viewers only look. */
export function canEdit(role: Role): boolean {
  return role === "admin" || role === "editor";
}

/** Only admins add, change and remove users. */
export function canManageUsers(role: Role): boolean {
  return role === "admin";
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

/** Lower-cases and checks an email address; null when it is not one. */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

export interface UserInput {
  role: Role;
}

export function parseUser(body: unknown): Parsed<UserInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  if (!isRole(body.role)) return fail(`role must be one of ${ROLES.join(", ")}`);
  return { ok: true, value: { role: body.role } };
}

/** A user of the admin as the API lists them. */
export interface AdminUser {
  email: string;
  role: Role;
  addedBy: string;
  addedAt: string;
}

/** The signed-in user, as `GET /v1/admin/me` returns it. */
export interface Me {
  email: string;
  role: Role;
  /** The owner (OWNER_EMAIL) is always an admin and cannot be changed in the admin. */
  owner: boolean;
}

export const KEY_NAME_MAX = 60;

/** Body of `POST /v1/admin/keys`. */
export interface KeyInput {
  /** What the key is for, e.g. "Claude on my laptop". */
  name: string;
}

export function parseKeyInput(body: unknown): Parsed<KeyInput> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const name = text(body.name);
  if (name === null || name.length > KEY_NAME_MAX) {
    return fail(`name must be 1 to ${KEY_NAME_MAX} characters`);
  }
  return { ok: true, value: { name } };
}

/** A personal API key as `GET /v1/admin/keys` lists it: never the key itself or its hash. */
export interface ApiKey {
  id: string;
  name: string;
  /** The 8 characters after `mlk_`, so that a person can tell their keys apart. */
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}
