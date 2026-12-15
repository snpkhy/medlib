import type { MessageEntity } from "grammy/types";

/** Hashtag → the key stored in `materials.type`. */
const TYPES = [
  ["лекція", "lecture"],
  ["методичка", "study_guide"],
  ["тести", "tests"],
  ["презентація", "presentation"],
  ["практична", "practical"],
  ["конспект", "notes"],
  ["підручник", "textbook"],
  ["питання", "questions"],
] as const;

export type MaterialType = (typeof TYPES)[number][1];
const TYPE_BY_HASHTAG = new Map<string, MaterialType>(TYPES);
/** Every type key, in the order the catalog lists them. */
export const MATERIAL_TYPES: readonly MaterialType[] = TYPES.map(([, key]) => key);

/** A subject as the parser needs it; aliases are lowercase and without '#'. */
export interface SubjectRef {
  id: number;
  slug: string;
  aliases: readonly string[];
}

export interface Metadata {
  course: number | null;
  type: MaterialType | null;
  subjectId: number | null;
  tags: string[];
}

const COURSE = /^(?:([1-6])курс|курс([1-6]))$/;

/** Takes the hashtags Telegram marked in the text and returns the text without them. */
export function splitHashtags(
  text: string,
  entities: readonly MessageEntity[],
): { hashtags: string[]; text: string } {
  const found = entities.filter((e) => e.type === "hashtag").sort((a, b) => a.offset - b.offset);
  const hashtags: string[] = [];
  let rest = "";
  let from = 0;
  for (const { offset, length } of found) {
    hashtags.push(text.slice(offset, offset + length));
    rest += text.slice(from, offset);
    from = offset + length;
  }
  const lines = (rest + text.slice(from))
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim());
  return {
    hashtags,
    text: lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}

/** Sorts hashtags into material fields. The first value of a field wins; the rest become tags. */
export function parseHashtags(
  hashtags: readonly string[],
  subjects: readonly SubjectRef[],
): Metadata {
  const result: Metadata = { course: null, type: null, subjectId: null, tags: [] };
  for (const hashtag of hashtags) {
    // Telegram counts `#tag@channel` as one hashtag.
    const [name = ""] = hashtag.replace(/^#/, "").split("@");
    const tag = name.normalize("NFC").toLowerCase();
    const keep = () => {
      if (!result.tags.includes(tag)) result.tags.push(tag);
    };
    const take = <K extends "course" | "type" | "subjectId">(key: K, value: Metadata[K]) => {
      if (result[key] === null) result[key] = value;
      else if (result[key] !== value) keep();
    };

    const course = COURSE.exec(tag);
    const type = TYPE_BY_HASHTAG.get(tag);
    const subject = subjects.find((s) => s.slug === tag || s.aliases.includes(tag));
    if (course) take("course", Number(course[1] ?? course[2]));
    else if (type) take("type", type);
    else if (subject) take("subjectId", subject.id);
    else keep();
  }
  return result;
}
