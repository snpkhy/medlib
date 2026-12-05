/**
 * Form state for each kind of content, and the request body built from it. Bodies are checked
 * with the same parsers the API uses, so a form that passes here is accepted there.
 */
import {
  type Catalog,
  type ExamMeta,
  isId,
  isQuestionNumber,
  type LocalText,
  normalizeEmail,
  type Parsed,
  parseExam,
  parseQuestion,
  parseSubject,
  parseTopic,
  type Question,
  type Role,
  type SubjectMeta,
  type TopicMeta,
} from "@medlib/shared";

function fail<T>(error: string): Parsed<T> {
  return { ok: false, error };
}

function checked<T>(body: T, parse: (body: unknown) => Parsed<unknown>): Parsed<T> {
  const parsed = parse(body);
  return parsed.ok ? { ok: true, value: body } : fail(parsed.error);
}

function local(uk: string, en: string): LocalText {
  return en.trim() === "" ? { uk: uk.trim() } : { uk: uk.trim(), en: en.trim() };
}

function newId(id: string, existing: string[]): Parsed<string> {
  const value = id.trim();
  if (!isId(value)) return fail("id: lower-case letters, digits, - and _, up to 64");
  if (existing.includes(value)) return fail(`id "${value}" is taken`);
  return { ok: true, value };
}

export interface Saved<T> {
  id: string;
  body: T;
}

// Subjects

export interface SubjectForm {
  id: string;
  nameUk: string;
  nameEn: string;
}

export function subjectForm(subject?: SubjectMeta): SubjectForm {
  return { id: subject?.id ?? "", nameUk: subject?.name.uk ?? "", nameEn: subject?.name.en ?? "" };
}

export interface SubjectBody {
  name: LocalText;
}

/** `taken` lists ids already in use; pass it only for a new subject. */
export function subjectBody(form: SubjectForm, taken?: string[]): Parsed<Saved<SubjectBody>> {
  const id = taken ? newId(form.id, taken) : { ok: true as const, value: form.id };
  if (!id.ok) return id;
  const body = checked({ name: local(form.nameUk, form.nameEn) }, parseSubject);
  return body.ok ? { ok: true, value: { id: id.value, body: body.value } } : body;
}

// Topics

export interface TopicForm {
  id: string;
  num: string;
  titleUk: string;
  titleEn: string;
}

export function topicForm(topic?: TopicMeta): TopicForm {
  return {
    id: topic?.id ?? "",
    num: topic?.num ?? "",
    titleUk: topic?.title.uk ?? "",
    titleEn: topic?.title.en ?? "",
  };
}

export interface TopicBody {
  num: string | null;
  title: LocalText;
}

export function topicBody(form: TopicForm, taken?: string[]): Parsed<Saved<TopicBody>> {
  const id = taken ? newId(form.id, taken) : { ok: true as const, value: form.id };
  if (!id.ok) return id;
  const num = form.num.trim();
  const body = checked(
    { num: num === "" ? null : num, title: local(form.titleUk, form.titleEn) },
    parseTopic,
  );
  return body.ok ? { ok: true, value: { id: id.value, body: body.value } } : body;
}

// Questions

export interface OptionForm {
  text: string;
  why: string;
  enText: string;
  enWhy: string;
}

export interface QuestionForm {
  n: string;
  q: string;
  options: OptionForm[];
  /** Index of the correct option. */
  a: number;
  /** Whether the question has an English version. */
  withEn: boolean;
  enQ: string;
}

/** Krok questions have five options. */
const NEW_OPTIONS = 5;

const emptyOption = (): OptionForm => ({ text: "", why: "", enText: "", enWhy: "" });

export function questionForm(question?: Question, n = ""): QuestionForm {
  if (!question) {
    return {
      n,
      q: "",
      options: Array.from({ length: NEW_OPTIONS }, emptyOption),
      a: 0,
      withEn: false,
      enQ: "",
    };
  }
  return {
    n: question.n,
    q: question.q,
    options: question.o.map((text, i) => ({
      text,
      why: question.e[i] ?? "",
      enText: question.en?.o[i] ?? "",
      enWhy: question.en?.e[i] ?? "",
    })),
    a: question.a,
    withEn: question.en !== undefined,
    enQ: question.en?.q ?? "",
  };
}

export function addOption(form: QuestionForm): QuestionForm {
  return { ...form, options: [...form.options, emptyOption()] };
}

/** Removes an option and keeps the same correct option marked. */
export function removeOption(form: QuestionForm, index: number): QuestionForm {
  const options = form.options.filter((_, i) => i !== index);
  let a = form.a;
  if (index < a) a -= 1;
  else if (index === a) a = 0;
  return { ...form, options, a };
}

export interface QuestionBody {
  q: string;
  o: string[];
  e: string[];
  a: number;
  en?: { q: string; o: string[]; e: string[] };
}

export function questionBody(form: QuestionForm, taken?: string[]): Parsed<Saved<QuestionBody>> {
  const n = form.n.trim();
  if (taken) {
    if (!isQuestionNumber(n)) return fail("number: letters, digits, . - _, up to 32");
    if (taken.includes(n)) return fail(`number "${n}" is taken`);
  }
  const body: QuestionBody = {
    q: form.q.trim(),
    o: form.options.map((o) => o.text.trim()),
    e: form.options.map((o) => o.why.trim()),
    a: form.a,
    ...(form.withEn
      ? {
          en: {
            q: form.enQ.trim(),
            o: form.options.map((o) => o.enText.trim()),
            e: form.options.map((o) => o.enWhy.trim()),
          },
        }
      : {}),
  };
  const parsed = checked(body, parseQuestion);
  return parsed.ok ? { ok: true, value: { id: n, body: parsed.value } } : parsed;
}

/** Suggests the number after the last one: "12" → "13", "1.9" → "1.10"; "" when unclear. */
export function nextQuestionNumber(ns: string[]): string {
  const last = ns.at(-1);
  if (last === undefined) return "1";
  const match = /^(.*?)(\d+)$/.exec(last);
  if (!match) return "";
  const next = `${match[1]}${Number(match[2]) + 1}`;
  return ns.includes(next) ? "" : next;
}

// Exams

export interface ExamForm {
  id: string;
  nameUk: string;
  nameEn: string;
  subjects: string[];
}

export function examForm(exam?: ExamMeta): ExamForm {
  return {
    id: exam?.id ?? "",
    nameUk: exam?.name.uk ?? "",
    nameEn: exam?.name.en ?? "",
    subjects: exam ? [...exam.subjects] : [],
  };
}

export interface ExamBody {
  name: LocalText;
  subjects: string[];
}

export function examBody(form: ExamForm, taken?: string[]): Parsed<Saved<ExamBody>> {
  const id = taken ? newId(form.id, taken) : { ok: true as const, value: form.id };
  if (!id.ok) return id;
  if (form.subjects.length === 0) return fail("pick at least one subject");
  const body = checked(
    { name: local(form.nameUk, form.nameEn), subjects: form.subjects },
    parseExam,
  );
  return body.ok ? { ok: true, value: { id: id.value, body: body.value } } : body;
}

export function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** Exams that would lose a subject if it were deleted. */
export function examsUsing(catalog: Catalog, subjectId: string): ExamMeta[] {
  return catalog.exams.filter((e) => e.subjects.includes(subjectId));
}

// Users

export interface UserForm {
  email: string;
  role: Role;
}

export const emptyUserForm = (): UserForm => ({ email: "", role: "editor" });

/** `taken` lists emails that already have access, the owner included. */
export function userBody(form: UserForm, taken: string[]): Parsed<UserForm> {
  const email = normalizeEmail(form.email);
  if (!email) return fail("not an email address");
  if (taken.includes(email)) return fail(`${email} already has access`);
  return { ok: true, value: { email, role: form.role } };
}
