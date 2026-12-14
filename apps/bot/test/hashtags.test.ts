import { describe, expect, it } from "vitest";
import { parseHashtags, splitHashtags } from "../src/lib/hashtags";

const SUBJECTS = [
  { id: 1, slug: "anatomy", aliases: ["анатомія", "анат"] },
  { id: 2, slug: "pharmacology", aliases: ["фармакологія", "фарма"] },
];
const none = { course: null, type: null, subjectId: null, tags: [] };
const parse = (...hashtags: string[]) => parseHashtags(hashtags, SUBJECTS);
const entitiesOf = (text: string) =>
  [...text.matchAll(/#[\p{L}\p{N}_]+/gu)].map((m) => ({
    type: "hashtag" as const,
    offset: m.index,
    length: m[0].length,
  }));

describe("parseHashtags", () => {
  it.each([1, 2, 3, 4, 5, 6])("reads course %i in both formats", (n) => {
    expect(parse(`#${n}курс`)).toEqual({ ...none, course: n });
    expect(parse(`#курс${n}`)).toEqual({ ...none, course: n });
  });

  it("keeps courses outside 1–6 as tags", () => {
    expect(parse("#0курс", "#7курс", "#курс12")).toEqual({
      ...none,
      tags: ["0курс", "7курс", "курс12"],
    });
  });

  it.each([
    ["лекція", "lecture"],
    ["методичка", "study_guide"],
    ["тести", "tests"],
    ["презентація", "presentation"],
    ["практична", "practical"],
    ["конспект", "notes"],
    ["підручник", "textbook"],
    ["питання", "questions"],
  ])("maps #%s to %s", (hashtag, type) => {
    expect(parse(`#${hashtag}`)).toEqual({ ...none, type });
  });

  it("finds a subject by slug or alias in any casing", () => {
    for (const hashtag of ["#anatomy", "#Анатомія", "#АНАТ"]) {
      expect(parse(hashtag).subjectId).toBe(1);
    }
    expect(parse("#фарма").subjectId).toBe(2);
  });

  it("reads a hashtag addressed to a channel without its suffix", () => {
    expect(parse("#анат@medlib_channel", "#крок@medlib_channel")).toEqual({
      ...none,
      subjectId: 1,
      tags: ["крок"],
    });
  });

  it("sorts mixed hashtags into fields and keeps the rest as lowercase tags", () => {
    expect(parse("#2Курс", "#Крок", "#анат", "#Лекція", "#модуль2")).toEqual({
      course: 2,
      type: "lecture",
      subjectId: 1,
      tags: ["крок", "модуль2"],
    });
  });

  it("takes the first value of a field and keeps a different second one as a tag", () => {
    expect(parse("#2курс", "#курс2", "#3курс", "#анат", "#фарма", "#анатомія")).toEqual({
      ...none,
      course: 2,
      subjectId: 1,
      tags: ["3курс", "фарма"],
    });
  });
});

describe("splitHashtags", () => {
  it("takes hashtags from the entities and removes them from the text", () => {
    const text = "Лекція 1: кістки #2курс #анат\n#лекція\n\nС#2 залишається";
    const entities = entitiesOf(text).slice(0, 3);
    expect(splitHashtags(text, entities)).toEqual({
      hashtags: ["#2курс", "#анат", "#лекція"],
      text: "Лекція 1: кістки\n\nС#2 залишається",
    });
  });
});
