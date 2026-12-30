/** The tools Claude sees: read the catalog and topics, save content, set courses. */

import {
  type Course,
  isId,
  isQuestionNumber,
  type LocalText,
  type Parsed,
  parseCourses,
  parseExam,
  parseQuestion,
  parseSubject,
  parseTopic,
} from "@medlib/shared";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { type ApiClient, ApiError } from "./client";

/** Told to the model when it connects. */
export const INSTRUCTIONS = `Edits the study content of medlib (tests for Ukrainian medical students) through its admin API.

Rules:
- Never invent questions, answer options, correct answers or explanations. Enter only content the user gives you (pasted text, a file, a document), and do not change its meaning. If the source has no explanation for an option, leave it as an empty string.
- Ukrainian (uk) is required; English (en) only when the source has it or the user asks for a translation.
- Read before you write: call list_catalog and get_topic first, so you use existing ids and the next free question number.
- The save tools refuse to overwrite something that exists unless replace is true. Set it only when the user asked to change that item.
- To change which courses (years of study) a subject is on, use set_subject_courses (one subject) or set_course_subjects (one course), not save_subject.
- With replace: true, an English text, topic number or place you leave out keeps its stored value. Pass null to remove an English text or a topic number.
- After a batch of changes, tell the user what you created or replaced.`;

/** Questions get_topic returns per call unless asked for more: large topics overflow a tool result. */
const PAGE = 20;
const MAX_PAGE = 50;

const text = (value: string): CallToolResult => ({ content: [{ type: "text", text: value }] });
const failure = (value: string): CallToolResult => ({ ...text(value), isError: true });

/** Runs a tool body; API and validation errors become an error result Claude can read and fix. */
async function run(body: () => Promise<string>): Promise<CallToolResult> {
  try {
    return text(await body());
  } catch (err) {
    if (err instanceof ApiError) return failure(`API error ${err.status}: ${err.message}`);
    if (err instanceof InvalidInput) return failure(err.message);
    throw err;
  }
}

class InvalidInput extends Error {}

function check<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw new InvalidInput(parsed.error);
  return parsed.value;
}

function checkId(value: string, field: string): void {
  if (!isId(value)) {
    throw new InvalidInput(`${field} must be lower case letters, digits, "-" or "_": "${value}"`);
  }
}

function checkNumber(value: string): void {
  if (!isQuestionNumber(value)) throw new InvalidInput(`n is not a question number: "${value}"`);
}

/**
 * The stored item a save would overwrite: refuses when it exists and replace is not set.
 * undefined means the save creates a new item.
 */
function existing<T>(
  stored: T | undefined,
  what: string,
  replace: boolean | undefined,
): T | undefined {
  if (stored !== undefined && !replace) {
    throw new InvalidInput(`${what} already exists; pass replace: true to overwrite it`);
  }
  return stored;
}

/** The value to save: a field the call left out (undefined) keeps the stored one; null removes it. */
function keep<T>(given: T | null | undefined, stored: T | null | undefined): T | null {
  return given === undefined ? (stored ?? null) : given;
}

type GivenText = { uk: string; en?: string | null | undefined };

/** "on courses 1, 3" or "on no course". */
function onCourses(courses: readonly Course[]): string {
  return courses.length === 0 ? "on no course" : `on courses ${courses.join(", ")}`;
}

/** A text to save: on replace, an English version the call left out keeps the stored one. */
function mergeText(given: GivenText, stored: LocalText | undefined): LocalText {
  const en = keep(given.en, stored?.en);
  return en === null ? { uk: given.uk } : { uk: given.uk, en };
}

const localText = z
  .strictObject({
    uk: z.string().describe("Ukrainian"),
    en: z
      .string()
      .nullable()
      .optional()
      .describe("English. On replace, omit to keep the stored one; null removes it"),
  })
  .describe("Text in Ukrainian, with an optional English version");
const id = (what: string) => z.string().describe(`${what} id: lower case letters, digits, - or _`);
const position = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe("Place in the list, from 0. Omit to keep the current place or to add at the end");
const course = z.number().int().min(1).max(6);
const replace = z
  .boolean()
  .optional()
  .describe(
    "true to overwrite an existing item. Only when the user asked to change it. Fields you leave out keep their stored value where the field says so",
  );
const questionText = {
  q: z.string().describe("The question"),
  o: z.array(z.string()).min(2).describe("Answer options"),
  e: z
    .array(z.string())
    .describe(
      "One explanation per option, in the same order; empty string when the source has none",
    ),
};

export function registerTools(server: McpServer, api: ApiClient): void {
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description: "The admin account the server acts as and its role (admin, editor or viewer).",
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const me = await api.me();
        return `${me.email}: ${me.role}${me.owner ? " (owner)" : ""}`;
      }),
  );

  server.registerTool(
    "list_catalog",
    {
      title: "List subjects, topics and exams",
      description:
        "All subjects with their courses (years of study 1–6; absent when on no course) and topics (id, number, title, question numbers in order), and the mock exams, as JSON.",
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true },
    },
    () => run(async () => JSON.stringify(await api.catalog())),
  );

  server.registerTool(
    "get_topic",
    {
      title: "Read a topic",
      description: `A topic with its questions, as JSON: q (question), o (options), e (explanations), a (index of the correct option), en (English). Returns ${PAGE} questions from "from" at a time; "total" is the number of questions and "next", when present, is the "from" of the next page. The lesson comes with the first page only.`,
      inputSchema: z.strictObject({
        subject: id("Subject"),
        topic: id("Topic"),
        from: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Index of the first question to return, from 0 (default 0)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_PAGE)
          .optional()
          .describe(`How many questions to return (default ${PAGE}, at most ${MAX_PAGE})`),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ subject, topic, from = 0, limit = PAGE }) =>
      run(async () => {
        checkId(subject, "subject");
        checkId(topic, "topic");
        const data = await api.topic(subject, topic);
        if (!data) throw new ApiError(404, `topic ${subject}/${topic} not found`);
        const { lesson, questions, ...meta } = data;
        const total = questions.length;
        const end = from + limit;
        return JSON.stringify({
          ...meta,
          ...(from === 0 && lesson ? { lesson } : {}),
          total,
          from,
          ...(end < total ? { next: end } : {}),
          questions: questions.slice(from, end),
        });
      }),
  );

  server.registerTool(
    "save_subject",
    {
      title: "Create or rename a subject",
      description: "Creates a subject, or with replace: true changes its name, place or courses.",
      inputSchema: z.strictObject({
        id: id("Subject"),
        name: localText,
        position,
        courses: z
          .array(course)
          .optional()
          .describe(
            "Courses (years of study, 1–6) the subject is taught on, each once; [] takes it off every course. Omit to keep the stored ones. Set only when the user says which courses",
          ),
        replace,
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.id, "id");
        check(parseSubject(args));
        const courses = args.courses === undefined ? null : check(parseCourses(args));
        const what = `subject ${args.id}`;
        const stored = existing(
          (await api.catalog()).subjects.find((s) => s.id === args.id),
          what,
          args.replace,
        );
        const input = check(
          parseSubject({ name: mergeText(args.name, stored?.name), position: args.position }),
        );
        await api.put(["subjects", args.id], input);
        if (courses) await api.put(["subjects", args.id, "courses"], { courses });
        return `${stored ? "replaced" : "created"} ${what}`;
      }),
  );

  server.registerTool(
    "set_subject_courses",
    {
      title: "Set the courses of a subject",
      description:
        "Sets all the courses (years of study, 1–6) one existing subject is taught on; [] takes it off every course. Only when the user says which courses.",
      inputSchema: z.strictObject({
        id: id("Subject"),
        courses: z.array(course).describe("All the courses of the subject, each once"),
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.id, "id");
        const courses = check(parseCourses(args));
        const subject = (await api.catalog()).subjects.find((s) => s.id === args.id);
        if (!subject) throw new ApiError(404, `subject ${args.id} not found`);
        if (String(subject.courses ?? []) === String(courses)) {
          return `no change: ${args.id} is ${onCourses(courses)}`;
        }
        await api.put(["subjects", args.id, "courses"], { courses });
        return `${args.id} is ${onCourses(courses)}`;
      }),
  );

  server.registerTool(
    "set_course_subjects",
    {
      title: "Add or remove the subjects of a course",
      description:
        "Adds subjects to one course (year of study, 1–6) or removes them from it; their other courses stay. Pass add, remove or both. Only when the user asked for it.",
      inputSchema: z.strictObject({
        course: course.describe("Course, 1–6"),
        add: z.array(z.string()).optional().describe("Ids of subjects to put on the course"),
        remove: z.array(z.string()).optional().describe("Ids of subjects to take off the course"),
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    ({ course, add = [], remove = [] }) =>
      run(async () => {
        const ids = [...add, ...remove];
        if (ids.length === 0) throw new InvalidInput("pass at least one subject in add or remove");
        for (const subject of ids) checkId(subject, "subject");
        if (new Set(ids).size !== ids.length) {
          throw new InvalidInput("name each subject once, in add or in remove");
        }
        const { subjects } = await api.catalog();
        const unknown = ids.filter((i) => !subjects.some((s) => s.id === i));
        if (unknown.length > 0) throw new InvalidInput(`unknown subjects: ${unknown.join(", ")}`);

        const coursesOf = (i: string) => subjects.find((s) => s.id === i)?.courses ?? [];
        const added = add.filter((i) => !coursesOf(i).includes(course as Course));
        const removed = remove.filter((i) => coursesOf(i).includes(course as Course));
        for (const i of added) {
          const courses = check(parseCourses({ courses: [...coursesOf(i), course] }));
          await api.put(["subjects", i, "courses"], { courses });
        }
        for (const i of removed) {
          const courses = coursesOf(i).filter((c) => c !== course);
          await api.put(["subjects", i, "courses"], { courses });
        }

        const changes = [
          ...(added.length > 0 ? [`added ${added.join(", ")}`] : []),
          ...(removed.length > 0 ? [`removed ${removed.join(", ")}`] : []),
        ];
        return `course ${course}: ${changes.join("; ") || "no change"}`;
      }),
  );

  server.registerTool(
    "save_topic",
    {
      title: "Create or rename a topic",
      description:
        "Creates a topic in a subject, or with replace: true changes its number, title or place. Questions stay.",
      inputSchema: z.strictObject({
        subject: id("Subject"),
        topic: id("Topic"),
        num: z
          .string()
          .nullable()
          .optional()
          .describe(
            'Topic number in the curriculum, e.g. "22". On replace, omit to keep the stored one; null removes it',
          ),
        title: localText,
        position,
        replace,
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        check(parseTopic(args));
        const subject = (await api.catalog()).subjects.find((s) => s.id === args.subject);
        if (!subject) throw new ApiError(404, `subject ${args.subject} not found`);
        const what = `topic ${args.subject}/${args.topic}`;
        const stored = existing(
          subject.topics.find((t) => t.id === args.topic),
          what,
          args.replace,
        );
        const input = check(
          parseTopic({
            num: keep(args.num, stored?.num),
            title: mergeText(args.title, stored?.title),
            position: args.position,
          }),
        );
        await api.put(["topics", args.subject, args.topic], input);
        return `${stored ? "replaced" : "created"} ${what}`;
      }),
  );

  server.registerTool(
    "save_question",
    {
      title: "Create or replace a test question",
      description:
        "Saves one question of a topic under its number n. Only from source material the user gave: never invent questions, answers or explanations. On replace, q, o, e and a are always overwritten; en and position keep their stored value when left out.",
      inputSchema: z.strictObject({
        subject: id("Subject"),
        topic: id("Topic"),
        n: z.string().describe('Question number inside the topic, e.g. "12" or "1.1"'),
        ...questionText,
        a: z.number().int().min(0).describe("Index of the correct option in o, from 0"),
        en: z
          .strictObject(questionText)
          .nullable()
          .optional()
          .describe(
            "English version with the same options in the same order. On replace, omit to keep the stored one; null removes it",
          ),
        position,
        replace,
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        checkNumber(args.n);
        // Checked before any API call, and again below with the stored values merged in.
        check(parseQuestion({ ...args, en: args.en ?? null }));
        const topic = await api.topic(args.subject, args.topic);
        if (!topic) throw new ApiError(404, `topic ${args.subject}/${args.topic} not found`);
        const what = `question ${args.subject}/${args.topic}/${args.n}`;
        const stored = existing(
          topic.questions.find((q) => q.n === args.n),
          what,
          args.replace,
        );
        const en = keep(args.en, stored?.en);
        if (args.en === undefined && en && en.o.length !== args.o.length) {
          throw new InvalidInput(
            `the stored English version of ${what} has ${en.o.length} options and the new one has ${args.o.length}: pass en, or en: null to remove it`,
          );
        }
        const input = check(
          parseQuestion({
            q: args.q,
            o: args.o,
            e: args.e,
            a: args.a,
            en,
            position: args.position,
          }),
        );
        await api.put(["questions", args.subject, args.topic, args.n], {
          ...input.text,
          a: input.a,
          en: input.en,
          position: input.position,
        });
        return `${stored ? "replaced" : "created"} ${what}`;
      }),
  );

  server.registerTool(
    "delete_question",
    {
      title: "Delete a test question",
      description: "Deletes one question. Only when the user asked to delete that question.",
      inputSchema: z.strictObject({ subject: id("Subject"), topic: id("Topic"), n: z.string() }),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        checkNumber(args.n);
        await api.remove(["questions", args.subject, args.topic, args.n]);
        return `deleted question ${args.subject}/${args.topic}/${args.n}`;
      }),
  );

  server.registerTool(
    "save_exam",
    {
      title: "Create or change a mock exam",
      description:
        "A mock exam on the КРОК / STEP tab draws its questions from the listed subjects. On replace, the subject list is overwritten.",
      inputSchema: z.strictObject({
        id: id("Exam"),
        name: localText,
        subjects: z.array(z.string()).describe("Ids of the subjects the exam draws from"),
        position,
        replace,
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.id, "id");
        check(parseExam(args));
        const catalog = await api.catalog();
        const what = `exam ${args.id}`;
        const stored = existing(
          catalog.exams.find((e) => e.id === args.id),
          what,
          args.replace,
        );
        const input = check(
          parseExam({
            name: mergeText(args.name, stored?.name),
            subjects: args.subjects,
            position: args.position,
          }),
        );
        const unknown = input.subjects.filter((s) => !catalog.subjects.some((c) => c.id === s));
        if (unknown.length > 0) throw new InvalidInput(`unknown subjects: ${unknown.join(", ")}`);
        await api.put(["exams", args.id], input);
        return `${stored ? "replaced" : "created"} ${what}`;
      }),
  );
}
