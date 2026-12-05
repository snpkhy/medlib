/** Turns log entries from the API into sentences an editor understands. */
import type { Catalog, LogEntry } from "@medlib/shared";
import type { Route } from "./routes";
import { nameOf, t } from "./texts";

export interface LogView {
  /** What happened: "Збережено", "Не вдалося зберегти", "Збій на сервері"… */
  what: string;
  /** What it happened to, named the way the admin names it. */
  where: string;
  /** Why it was refused or what failed, when known. */
  detail: string | null;
  /** The screen of the thing the entry is about, when it still exists. */
  open: Route | null;
}

interface Thing {
  name: string;
  open: Route | null;
}

/** What a log target points at, named the way the admin names it. */
function thingOf(target: string, catalog: Catalog): Thing | null {
  const parts = target.split("/").map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const admin = parts[0] === "admin";
  const [kind, a = "", b = "", c = ""] = admin ? parts.slice(1) : parts;
  const subject = catalog.subjects.find((s) => s.id === a);
  const topic = subject?.topics.find((x) => x.id === b);
  switch (kind) {
    case "subjects":
      return {
        name: t.logSubject(subject ? nameOf(subject.name) : a),
        open: subject ? { name: "subject", subjectId: a } : null,
      };
    case "topics":
      if (!admin) return { name: t.logTopicQuestions(topic ? nameOf(topic.title) : b), open: null };
      return {
        name: t.logTopic(topic ? nameOf(topic.title) : b),
        open: topic ? { name: "topic", subjectId: a, topicId: b } : null,
      };
    case "questions":
      return {
        name: t.logQuestion(c, topic ? nameOf(topic.title) : b),
        open: topic?.ns.includes(c) ? { name: "question", subjectId: a, topicId: b, n: c } : null,
      };
    case "exams": {
      const exam = catalog.exams.find((e) => e.id === a);
      return {
        name: t.logExam(exam ? nameOf(exam.name) : a),
        open: exam ? { name: "exam", examId: a } : null,
      };
    }
    case "users":
      return { name: t.logUser(a), open: null };
    case "catalog":
      return { name: t.logCatalog, open: null };
    default:
      return null;
  }
}

/** Known reasons from the API, in Ukrainian; anything else is shown as the API wrote it. */
function reasonText(entry: LogEntry): string | null {
  if (entry.status === 403) return t.logForbidden;
  if (entry.status === 404) return t.logGone;
  if (entry.status === 413) return t.logTooLarge;
  if (entry.level === "error") return entry.message ? t.logServerDetail(entry.message) : null;
  if (
    entry.message === "body must be valid JSON" ||
    entry.message === "body must be a JSON object"
  ) {
    return t.logBadBody;
  }
  if (entry.message === "body too large") return t.logTooLarge;
  return entry.message;
}

export function describeLog(entry: LogEntry, catalog: Catalog): LogView {
  const isUsers = /^admin\/users(\/|$)/.test(entry.target);
  const thing = thingOf(entry.target, catalog);
  const open = thing?.open ?? null;
  const where = thing?.name ?? entry.target;
  const remove = entry.method === "DELETE";

  if (entry.status === 403 && entry.message?.startsWith("signed in, but not a user")) {
    return { what: t.logStranger, where: t.logSignIn, detail: t.logStrangerDetail, open: null };
  }
  if (entry.level === "info") {
    const what = isUsers
      ? remove
        ? t.logUserRemoved
        : t.logUserSaved
      : remove
        ? t.logRemoved
        : t.logSaved;
    return { what, where, detail: null, open };
  }
  const what = entry.level === "error" ? t.logFailed : remove ? t.logNotRemoved : t.logNotSaved;
  return { what, where, detail: reasonText(entry), open };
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
