import { MATERIAL_TYPES, type MaterialType } from "./hashtags";

/** A course 1..6, or null for materials without a course («Без курсу»), encoded as `c0`. */
export type CatalogCourse = number | null;
/** A material type, or null for materials without one («Інше»), encoded as `t-`. */
export type CatalogType = MaterialType | null;

/** One screen of the catalog (SPEC §7.5), as carried in callback data (SPEC §8). */
export type Browse =
  | { level: "courses" }
  | { level: "subjects"; course: CatalogCourse }
  | { level: "types"; course: CatalogCourse; subjectId: number }
  | {
      level: "materials";
      course: CatalogCourse;
      subjectId: number;
      type: CatalogType;
      page: number;
    };

/** Telegram's limit for callback data. */
const MAX_BYTES = 64;
const BROWSE = /^b(?::c([0-6])(?::s([1-9]\d{0,15})(?::t([a-z_]+|-):p(0|[1-9]\d{0,5}))?)?)?$/;

const isType = (value: string): value is MaterialType =>
  (MATERIAL_TYPES as readonly string[]).includes(value);

function checked(data: string): string {
  if (new TextEncoder().encode(data).length > MAX_BYTES) {
    throw new Error(`Callback data over ${MAX_BYTES} bytes: ${data}`);
  }
  return data;
}

/** `b`, `b:c2`, `b:c2:s5` or `b:c2:s5:tlecture:p1`; pages count from 0. */
export function encodeBrowse(browse: Browse): string {
  if (browse.level === "courses") return "b";
  const course = `b:c${browse.course ?? 0}`;
  if (browse.level === "subjects") return course;
  const subject = `${course}:s${browse.subjectId}`;
  if (browse.level === "types") return subject;
  return checked(`${subject}:t${browse.type ?? "-"}:p${browse.page}`);
}

/** The screen in `data`, or null for anything this codec did not write. */
export function decodeBrowse(data: string): Browse | null {
  const match = BROWSE.exec(data);
  if (!match) return null;
  const [, course, subject, type, page] = match;
  if (course === undefined) return { level: "courses" };
  const at = { course: course === "0" ? null : Number(course) };
  if (subject === undefined) return { level: "subjects", ...at };
  const subjectId = Number(subject);
  if (type === undefined || page === undefined) return { level: "types", ...at, subjectId };
  if (type !== "-" && !isType(type)) return null;
  return {
    level: "materials",
    ...at,
    subjectId,
    type: isType(type) ? type : null,
    page: Number(page),
  };
}

/** Sends material `id` (handled in handlers/delivery.ts). */
export function deliverData(id: number): string {
  return checked(`d:${id}`);
}
