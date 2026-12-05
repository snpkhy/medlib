/** Turns log entries from the API into sentences an editor understands. */
import type { Catalog, LogEntry } from "@medlib/shared";
import type { Route } from "./routes";
import { nameOf, t } from "./texts";

export interface LogView {
  title: string;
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
  const topicName = topic ? t.logTopic(nameOf(topic.title)) : t.logTopic(b);
  switch (kind) {
    case "subjects":
      return {
        name: t.logSubject(subject ? nameOf(subject.name) : a),
        open: subject ? { name: "subject", subjectId: a } : null,
      };
    case "topics":
      if (!admin) return { name: t.logTopicQuestions(topic ? nameOf(topic.title) : b), open: null };
      return { name: topicName, open: topic ? { name: "topic", subjectId: a, topicId: b } : null };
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
      return { name: a, open: null };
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
  const name = thing?.name ?? entry.target;
  const remove = entry.method === "DELETE";

  if (entry.status === 403 && entry.message?.startsWith("signed in, but not a user")) {
    return { title: t.logStranger(entry.actor ?? "?"), detail: t.logStrangerDetail, open: null };
  }
  if (entry.level === "info") {
    if (isUsers)
      return { title: remove ? t.logUserRemoved(name) : t.logUserSaved(name), detail: null, open };
    return { title: remove ? t.logRemoved(name) : t.logSaved(name), detail: null, open };
  }
  const change = entry.method === "PUT" || remove;
  const title =
    entry.level === "error"
      ? t.logFailed(change ? name : entry.target === "catalog" ? t.logCatalog : name)
      : remove
        ? t.logNotRemoved(name)
        : t.logNotSaved(name);
  return { title, detail: reasonText(entry), open };
}

/** "щойно", "5 хв тому", "3 год тому", or a date and time for older entries. */
export function timeAgo(at: string, now: Date): string {
  const time = new Date(`${at.replace(" ", "T")}Z`);
  if (Number.isNaN(time.getTime())) return at;
  const minutes = Math.floor((now.getTime() - time.getTime()) / 60_000);
  if (minutes < 1) return t.justNow;
  if (minutes < 60) return t.minutesAgo(minutes);
  if (minutes < 24 * 60) return t.hoursAgo(Math.floor(minutes / 60));
  return time.toLocaleString(t.locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
