/** Turns log entries from the API into something an editor understands at a glance. */
import { type Catalog, isRole, type LogChange, type LogEntry } from "@medlib/shared";
import type { Route } from "./routes";
import { nameOf, t } from "./texts";

export interface LogView {
  /** One sentence: "Змінено питання", "Не вдалося зберегти тему"… */
  what: string;
  /** For an update: one line per changed field, e.g. "Правильна відповідь: A → C". */
  changes: string[];
  /** Where in the admin it happened, from the section down to the item. */
  where: string[];
  /** Why it was refused or what failed, when known. */
  detail: string | null;
  /** The screen of the thing the entry is about, when it still exists. */
  open: Route | null;
}

type Kind = "subject" | "topic" | "question" | "exam" | "user" | "lesson" | "media";

interface Place {
  kind: Kind | null;
  where: string[];
  open: Route | null;
}

const MAX_PLACE = 40;

function shorten(text: string): string {
  return text.length > MAX_PLACE ? `${text.slice(0, MAX_PLACE - 1).trimEnd()}…` : text;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** What a log target points at, as a path through the admin. */
function placeOf(target: string, catalog: Catalog): Place {
  const parts = target.split("/").map(decode);
  const admin = parts[0] === "admin";
  const [section, a = "", b = "", c = ""] = admin ? parts.slice(1) : parts;
  const subject = catalog.subjects.find((s) => s.id === a);
  const subjectName = subject ? nameOf(subject.name) : a;
  const topic = subject?.topics.find((x) => x.id === b);
  // A topic goes by its number: full titles can be a paragraph long.
  const topicName = topic ? t.logTopicPlace(topic.num, shorten(nameOf(topic.title))) : b;
  const { logPlaces: p } = t;

  if (!admin) {
    if (section === "catalog") return { kind: null, where: [p.app, p.catalog], open: null };
    if (section === "topics")
      return { kind: null, where: [p.app, subjectName, topicName], open: null };
    return { kind: null, where: [target], open: null };
  }
  switch (section) {
    case "subjects":
      return {
        kind: "subject",
        where: [p.content, subjectName],
        open: subject ? { name: "subject", subjectId: a } : null,
      };
    case "topics":
      return {
        kind: "topic",
        where: [p.content, subjectName, topicName],
        open: topic ? { name: "topic", subjectId: a, topicId: b } : null,
      };
    case "questions":
      return {
        kind: "question",
        where: [p.content, subjectName, topicName, t.logQuestionPlace(c)],
        open: topic?.ns.includes(c) ? { name: "question", subjectId: a, topicId: b, n: c } : null,
      };
    case "lessons":
      return {
        kind: "lesson",
        where: [p.content, subjectName, topicName, p.lesson],
        open: topic ? { name: "topic", subjectId: a, topicId: b } : null,
      };
    case "media":
      return { kind: "media", where: a ? [p.media, a] : [p.media], open: null };
    case "exams": {
      const exam = catalog.exams.find((e) => e.id === a);
      return {
        kind: "exam",
        where: [p.exams, exam ? nameOf(exam.name) : a],
        open: exam ? { name: "exam", examId: a } : null,
      };
    }
    case "users":
      return { kind: a ? "user" : null, where: a ? [p.users, a] : [p.users], open: null };
    case "logs":
      return { kind: null, where: [p.logs], open: null };
    case "me":
      return { kind: null, where: [p.signIn], open: null };
    default:
      return { kind: null, where: [target], open: null };
  }
}

/** Known reasons from the API in plain words; anything else is shown as the API wrote it. */
function reasonText(entry: LogEntry): string | null {
  if (entry.level === "error") return t.logServerDetail;
  if (entry.status === 403) return t.logForbidden;
  if (entry.status === 404) return t.logGone;
  if (entry.status === 413 || entry.message === "body too large") return t.logTooLarge;
  if (
    entry.message === "body must be valid JSON" ||
    entry.message === "body must be a JSON object"
  ) {
    return t.logBadBody;
  }
  return entry.message;
}

function valueText(change: LogChange, value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return t.logEmpty;
  if (change.field === "answer") {
    const index = Number(value);
    return Number.isInteger(index) ? String.fromCharCode(65 + index) : value;
  }
  if (change.field === "position") {
    const index = Number(value);
    return Number.isInteger(index) ? String(index + 1) : value;
  }
  if (change.field === "role" && isRole(value)) return t.roleNames[value];
  if (change.field === "courses") return value.split(",").join(", ");
  return value;
}

/** "Правильна відповідь: A → C", or just the field's name when its values are long. */
export function changeText(change: LogChange): string {
  const label = t.logFields[change.field] ?? change.field;
  if (!("from" in change) && !("to" in change)) return label;
  return `${label}: ${valueText(change, change.from)} → ${valueText(change, change.to)}`;
}

export function describeLog(entry: LogEntry, catalog: Catalog): LogView {
  const place = placeOf(entry.target, catalog);
  const remove = entry.method === "DELETE";
  const change = remove || entry.method === "PUT";
  const base = { where: place.where, open: place.open, changes: [] as string[] };

  if (entry.status === 403 && entry.message?.startsWith("signed in, but not a user")) {
    return {
      ...base,
      what: t.logStranger,
      where: [t.logPlaces.signIn],
      detail: t.logStrangerDetail,
    };
  }
  if (entry.level === "error") {
    const what = !change ? t.logFailedLoad : remove ? t.logFailedDelete : t.logFailedSave;
    return { ...base, what, detail: reasonText(entry) };
  }
  if (entry.level === "warn") {
    const what = place.kind
      ? t.logWhat[remove ? "notDeleted" : "notSaved"][place.kind]
      : t.logFailedSave;
    return { ...base, what, detail: reasonText(entry) };
  }
  // Entries written before the API recorded the action say only "saved" or "deleted".
  // Uploading an image that is already stored changes nothing, but it is still an upload.
  const action = entry.action ?? (place.kind === "media" && !remove ? "created" : null);
  const what =
    action && place.kind ? t.logWhat[action][place.kind] : remove ? t.logDeletedOld : t.logSavedOld;
  const changes =
    action === "updated" && entry.changes
      ? entry.changes.length > 0
        ? entry.changes.map(changeText)
        : [t.logNoChanges]
      : [];
  return { ...base, what, changes, detail: null };
}

/** The date and the time of an entry in the admin's language, or null for text it cannot read. */
export function dateAndTime(
  at: string,
  timeZone?: string,
): { date: string; time: string; iso: string } | null {
  const iso = `${at.replace(" ", "T")}Z`;
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return null;
  return {
    date: time.toLocaleDateString(t.locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone,
    }),
    time: time.toLocaleTimeString(t.locale, { hour: "2-digit", minute: "2-digit", timeZone }),
    iso,
  };
}

/**
 * Everything a developer needs about one entry, as plain text to paste into a message. The labels
 * stay in English so the report reads the same whoever copied it; the summary is in the admin's
 * language.
 */
export function logReport(entry: LogEntry, view: LogView): string {
  const lines = [
    `MedLib admin log #${entry.id}`,
    `What: ${view.what}`,
    ...view.changes.map((line) => `  - ${line}`),
    `Where: ${view.where.join(" > ")}`,
    `Who: ${entry.actor ?? "system"}`,
    `Time (UTC): ${entry.at}`,
    `Request: ${entry.method} /v1/${entry.target}`,
    `Response: ${entry.status}${entry.message ? ` ${entry.message}` : ""}`,
  ];
  if (entry.requestId) lines.push(`Request id: ${entry.requestId}`);
  if (entry.durationMs !== null) lines.push(`Duration: ${entry.durationMs} ms`);
  if (entry.changes?.length) lines.push(`Changes: ${JSON.stringify(entry.changes)}`);
  if (entry.details) lines.push("Details:", entry.details);
  return lines.join("\n");
}
