/** The tools Claude sees: read the catalog and topics, and save subjects, topics, questions, exams. */

import {
  isId,
  isQuestionNumber,
  type Parsed,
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
- After a batch of changes, tell the user what you created or replaced.`;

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

function exists(
  found: boolean,
  what: string,
  replace: boolean | undefined,
): "created" | "replaced" {
  if (found && !replace) {
    throw new InvalidInput(`${what} already exists; pass replace: true to overwrite it`);
  }
  return found ? "replaced" : "created";
}

const localText = z
  .object({ uk: z.string().describe("Ukrainian"), en: z.string().optional().describe("English") })
  .describe("Text in Ukrainian, with an optional English version");
const id = (what: string) => z.string().describe(`${what} id: lower case letters, digits, - or _`);
const position = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe("Place in the list, from 0. Omit to keep the current place or to add at the end");
const replace = z
  .boolean()
  .optional()
  .describe("true to overwrite an existing item. Only when the user asked to change it");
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
        "All subjects with their topics (id, number, title, question numbers in order) and the mock exams.",
      annotations: { readOnlyHint: true },
    },
    () => run(async () => JSON.stringify(await api.catalog(), null, 2)),
  );

  server.registerTool(
    "get_topic",
    {
      title: "Read a topic",
      description:
        "A topic with all its questions: q (question), o (options), e (explanations), a (index of the correct option), en (English).",
      inputSchema: { subject: id("Subject"), topic: id("Topic") },
      annotations: { readOnlyHint: true },
    },
    ({ subject, topic }) =>
      run(async () => {
        checkId(subject, "subject");
        checkId(topic, "topic");
        const data = await api.topic(subject, topic);
        if (!data) throw new ApiError(404, `topic ${subject}/${topic} not found`);
        return JSON.stringify(data, null, 2);
      }),
  );

  server.registerTool(
    "save_subject",
    {
      title: "Create or rename a subject",
      description: "Creates a subject, or with replace: true changes its name or place.",
      inputSchema: { id: id("Subject"), name: localText, position, replace },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.id, "id");
        const input = check(parseSubject(args));
        const catalog = await api.catalog();
        const what = `subject ${args.id}`;
        const result = exists(
          catalog.subjects.some((s) => s.id === args.id),
          what,
          args.replace,
        );
        await api.put(["subjects", args.id], input);
        return `${result} ${what}`;
      }),
  );

  server.registerTool(
    "save_topic",
    {
      title: "Create or rename a topic",
      description:
        "Creates a topic in a subject, or with replace: true changes its number, title or place. Questions stay.",
      inputSchema: {
        subject: id("Subject"),
        topic: id("Topic"),
        num: z.string().optional().describe('Topic number in the curriculum, e.g. "22"'),
        title: localText,
        position,
        replace,
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        const input = check(parseTopic(args));
        const subject = (await api.catalog()).subjects.find((s) => s.id === args.subject);
        if (!subject) throw new ApiError(404, `subject ${args.subject} not found`);
        const what = `topic ${args.subject}/${args.topic}`;
        const result = exists(
          subject.topics.some((t) => t.id === args.topic),
          what,
          args.replace,
        );
        await api.put(["topics", args.subject, args.topic], input);
        return `${result} ${what}`;
      }),
  );

  server.registerTool(
    "save_question",
    {
      title: "Create or replace a test question",
      description:
        "Saves one question of a topic under its number n. Only from source material the user gave: never invent questions, answers or explanations.",
      inputSchema: {
        subject: id("Subject"),
        topic: id("Topic"),
        n: z.string().describe('Question number inside the topic, e.g. "12" or "1.1"'),
        ...questionText,
        a: z.number().int().min(0).describe("Index of the correct option in o, from 0"),
        en: z
          .object(questionText)
          .optional()
          .describe("English version with the same options in the same order"),
        position,
        replace,
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        if (!isQuestionNumber(args.n))
          throw new InvalidInput(`n is not a question number: "${args.n}"`);
        const input = check(parseQuestion(args));
        const topic = await api.topic(args.subject, args.topic);
        if (!topic) throw new ApiError(404, `topic ${args.subject}/${args.topic} not found`);
        const what = `question ${args.subject}/${args.topic}/${args.n}`;
        const result = exists(
          topic.questions.some((q) => q.n === args.n),
          what,
          args.replace,
        );
        await api.put(["questions", args.subject, args.topic, args.n], {
          ...input.text,
          a: input.a,
          en: input.en,
          position: input.position,
        });
        return `${result} ${what}`;
      }),
  );

  server.registerTool(
    "delete_question",
    {
      title: "Delete a test question",
      description: "Deletes one question. Only when the user asked to delete that question.",
      inputSchema: { subject: id("Subject"), topic: id("Topic"), n: z.string() },
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.subject, "subject");
        checkId(args.topic, "topic");
        if (!isQuestionNumber(args.n))
          throw new InvalidInput(`n is not a question number: "${args.n}"`);
        await api.remove(["questions", args.subject, args.topic, args.n]);
        return `deleted question ${args.subject}/${args.topic}/${args.n}`;
      }),
  );

  server.registerTool(
    "save_exam",
    {
      title: "Create or change a mock exam",
      description:
        "A mock exam on the КРОК / STEP tab draws its questions from the listed subjects.",
      inputSchema: {
        id: id("Exam"),
        name: localText,
        subjects: z.array(z.string()).describe("Ids of the subjects the exam draws from"),
        position,
        replace,
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        checkId(args.id, "id");
        const input = check(parseExam(args));
        const catalog = await api.catalog();
        const unknown = input.subjects.filter((s) => !catalog.subjects.some((c) => c.id === s));
        if (unknown.length > 0) throw new InvalidInput(`unknown subjects: ${unknown.join(", ")}`);
        const what = `exam ${args.id}`;
        const result = exists(
          catalog.exams.some((e) => e.id === args.id),
          what,
          args.replace,
        );
        await api.put(["exams", args.id], input);
        return `${result} ${what}`;
      }),
  );
}
