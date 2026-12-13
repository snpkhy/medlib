/** Screens of the admin as hash paths, e.g. `#/s/anatomy/topic1/12`. `+` stands for "new". */
import { isId, isQuestionNumber } from "@medlib/shared";

export const NEW = "+";

export type Route =
  | { name: "home" }
  /** subjectId null = a new subject. */
  | { name: "subject"; subjectId: string | null }
  | { name: "topic"; subjectId: string; topicId: string | null }
  | { name: "question"; subjectId: string; topicId: string; n: string | null }
  | { name: "exam"; examId: string | null }
  /** Admins only. */
  | { name: "users" }
  /** Admins and editors. */
  | { name: "logs" }
  /** Which subjects are on which course; admins and editors. */
  | { name: "courses" };

const HOME: Route = { name: "home" };

/** An id segment, NEW for a new item, or undefined when the segment is not valid. */
function segment(
  value: string | undefined,
  valid: (s: string) => boolean,
): string | null | undefined {
  if (value === NEW) return null;
  return value !== undefined && valid(value) ? value : undefined;
}

export function parseRoute(path: string): Route {
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const [head, a, b, c, ...rest] = parts;
  if (rest.length > 0) return HOME;

  if (head === "users" && parts.length === 1) return { name: "users" };
  if (head === "logs" && parts.length === 1) return { name: "logs" };
  if (head === "courses" && parts.length === 1) return { name: "courses" };
  if (head === "exams" && parts.length === 2) {
    const examId = segment(a, isId);
    return examId === undefined ? HOME : { name: "exam", examId };
  }
  if (head !== "s") return HOME;

  if (parts.length === 2) {
    const subjectId = segment(a, isId);
    return subjectId === undefined ? HOME : { name: "subject", subjectId };
  }
  if (a === undefined || !isId(a)) return HOME;
  if (parts.length === 3) {
    const topicId = segment(b, isId);
    return topicId === undefined ? HOME : { name: "topic", subjectId: a, topicId };
  }
  if (b === undefined || !isId(b)) return HOME;
  const n = segment(c, isQuestionNumber);
  return n === undefined ? HOME : { name: "question", subjectId: a, topicId: b, n };
}

const part = (id: string | null): string => (id === null ? NEW : encodeURIComponent(id));

export function routePath(route: Route): string {
  switch (route.name) {
    case "home":
      return "/";
    case "subject":
      return `/s/${part(route.subjectId)}`;
    case "topic":
      return `/s/${part(route.subjectId)}/${part(route.topicId)}`;
    case "question":
      return `/s/${part(route.subjectId)}/${part(route.topicId)}/${part(route.n)}`;
    case "exam":
      return `/exams/${part(route.examId)}`;
    case "users":
      return "/users";
    case "logs":
      return "/logs";
    case "courses":
      return "/courses";
  }
}

/** The screen one level up. */
export function parentRoute(route: Route): Route {
  switch (route.name) {
    case "home":
    case "subject":
    case "exam":
    case "users":
    case "logs":
    case "courses":
      return HOME;
    case "topic":
      return { name: "subject", subjectId: route.subjectId };
    case "question":
      return { name: "topic", subjectId: route.subjectId, topicId: route.topicId };
  }
}
