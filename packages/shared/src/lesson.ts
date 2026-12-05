/**
 * Topic lessons: study text an editor writes in the admin and a student reads on the website
 * before the topic's test.
 *
 * The text uses a small part of Markdown. It is parsed into blocks here and rendered by each app
 * as React elements, never as HTML, so a lesson cannot inject markup or scripts.
 *
 *   # Heading            ## Smaller heading
 *   - item  or  * item   1. numbered item
 *   > an important note
 *   ![caption](media/<key>)   an image uploaded through the admin, on a line of its own
 *   **bold**  *italic*  [link text](https://…)
 *
 * A blank line ends a paragraph, a list or a note.
 */
import type { LocalText } from "./content";
import type { Parsed } from "./validate";

const fail = <T>(error: string): Parsed<T> => ({ ok: false, error });
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Longest lesson text per language. A long lesson is a few tens of thousands of characters. */
export const LESSON_MAX_CHARS = 100_000;

/** Image types the admin accepts, by MIME type, with the file extension each gets. */
export const MEDIA_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;
export type MediaType = keyof typeof MEDIA_TYPES;
/** Largest image upload. */
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

/** Uploaded images are named by the first 32 hex digits of their SHA-256 and their extension. */
const MEDIA_KEY = /^[0-9a-f]{32}\.(png|jpg|webp|gif)$/;

export function isMediaKey(value: unknown): value is string {
  return typeof value === "string" && MEDIA_KEY.test(value);
}

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === "string" && Object.hasOwn(MEDIA_TYPES, value);
}

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "italic"; children: Inline[] }
  | { kind: "link"; href: string; children: Inline[] };

export type LessonBlock =
  | { kind: "heading"; level: 2 | 3; children: Inline[] }
  | { kind: "paragraph"; children: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "note"; children: Inline[] }
  | { kind: "image"; key: string; alt: string };

const IMAGE = /^!\[([^\]]*)\]\(media\/([^)\s]+)\)$/;
const HEADING = /^(#{1,2})\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const NUMBERED = /^\d+[.)]\s+(.*)$/;
const NOTE = /^>\s?(.*)$/;

/** Only web links: no javascript:, data: or relative addresses. */
function safeHref(href: string): string | null {
  return /^https?:\/\/[^\s/?#]+\.[^\s]*$/i.test(href) ? href : null;
}

/** **bold**, *italic* or _italic_, and [text](https://…); everything else is plain text. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let plain = "";
  const flush = () => {
    if (plain) out.push({ kind: "text", text: plain });
    plain = "";
  };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const bold = /^\*\*(.+?)\*\*/.exec(rest);
    if (bold?.[1]) {
      flush();
      out.push({ kind: "bold", children: parseInline(bold[1]) });
      i += bold[0].length;
      continue;
    }
    const italic = /^\*([^*\s][^*]*?)\*/.exec(rest) ?? /^_([^_\s][^_]*?)_/.exec(rest);
    if (italic?.[1]) {
      flush();
      out.push({ kind: "italic", children: parseInline(italic[1]) });
      i += italic[0].length;
      continue;
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest);
    const href = link?.[2] ? safeHref(link[2]) : null;
    if (link?.[1] && href) {
      flush();
      out.push({ kind: "link", href, children: parseInline(link[1]) });
      i += link[0].length;
      continue;
    }
    plain += text[i];
    i += 1;
  }
  flush();
  return out;
}

/** Splits a lesson into blocks. Unknown syntax stays as text. */
export function parseLesson(text: string): LessonBlock[] {
  const blocks: LessonBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let note: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", children: parseInline(paragraph.join(" ")) });
    }
    if (list) {
      blocks.push({ kind: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    }
    if (note.length) blocks.push({ kind: "note", children: parseInline(note.join(" ")) });
    paragraph = [];
    list = null;
    note = [];
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line === "") {
      flush();
      continue;
    }
    const image = IMAGE.exec(line);
    if (image && isMediaKey(image[2])) {
      flush();
      blocks.push({ kind: "image", key: image[2] ?? "", alt: (image[1] ?? "").trim() });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const level = heading[1] === "#" ? 2 : 3;
      blocks.push({ kind: "heading", level, children: parseInline(heading[2] ?? "") });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet ?? numbered;
    if (item) {
      const ordered = numbered !== null;
      if (paragraph.length || note.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(item[1] ?? "");
      continue;
    }
    const quoted = NOTE.exec(line);
    if (quoted) {
      if (paragraph.length || list) flush();
      note.push(quoted[1] ?? "");
      continue;
    }
    if (list) {
      // A line right under a list item continues it.
      const last = list.items.length - 1;
      list.items[last] = `${list.items[last]} ${line}`;
      continue;
    }
    if (note.length) flush();
    paragraph.push(line);
  }
  flush();
  return blocks;
}

/** The keys of the images a lesson shows, in order. */
export function lessonMedia(text: string): string[] {
  return parseLesson(text).flatMap((b) => (b.kind === "image" ? [b.key] : []));
}

function lessonText(value: unknown, field: string, required: boolean): Parsed<string | null> {
  if (value === undefined || value === null || value === "") {
    return required ? fail(`${field} is required`) : { ok: true, value: null };
  }
  if (typeof value !== "string") return fail(`${field} must be text`);
  const text = value.replace(/\r\n?/g, "\n").trim();
  if (text === "") {
    return required ? fail(`${field} is required`) : { ok: true, value: null };
  }
  if (text.length > LESSON_MAX_CHARS) {
    return fail(`${field} is longer than ${LESSON_MAX_CHARS} characters`);
  }
  return { ok: true, value: text };
}

/** `PUT /v1/admin/lessons/<subject>/<topic>`: `{uk, en?}`. */
export function parseLessonInput(body: unknown): Parsed<LocalText> {
  if (!isRecord(body)) return fail("body must be a JSON object");
  const uk = lessonText(body.uk, "uk", true);
  if (!uk.ok) return uk;
  const en = lessonText(body.en, "en", false);
  if (!en.ok) return en;
  return {
    ok: true,
    value: en.value ? { uk: uk.value ?? "", en: en.value } : { uk: uk.value ?? "" },
  };
}
