import { describe, expect, it } from "vitest";
import { applyReset, mergeState } from "../src/lib/merge";
import { dayKey, emptyState, newSession, recordAnswer, type State } from "../src/lib/progress";

const T0 = new Date(2026, 10, 28, 10, 0, 0).getTime();
const DAY = 86_400_000;

const exam = (at: number, correct = 1) => ({ at, total: 30, correct, ms: 1000 });

describe("mergeState", () => {
  it("keeps the answers of both devices", () => {
    const phone = recordAnswer(emptyState(), "a", true, T0);
    const laptop = recordAnswer(emptyState(), "b", false, T0 + DAY);
    const merged = mergeState(phone, laptop);
    expect(merged.q).toEqual({ a: phone.q.a, b: laptop.q.b });
    expect(Object.keys(merged.days).sort()).toEqual([dayKey(T0), dayKey(T0 + DAY)]);
  });

  it("takes the later answer to the same question, whichever side has it", () => {
    const older = recordAnswer(emptyState(), "a", true, T0);
    const newer = recordAnswer(emptyState(), "a", false, T0 + 1);
    expect(mergeState(older, newer).q.a).toEqual(newer.q.a);
    expect(mergeState(newer, older).q.a).toEqual(newer.q.a);
  });

  it("does not count the same day twice", () => {
    const base = recordAnswer(emptyState(), "a", true, T0, 500);
    const more = recordAnswer(base, "b", true, T0, 500);
    expect(mergeState(base, more).days).toEqual(more.days);
    expect(mergeState(more, more).days).toEqual(more.days);
  });

  it("unites exam results, newest first, without duplicates", () => {
    const local: State = { ...emptyState(), exams: [exam(T0 + 2), exam(T0)] };
    const remote: State = { ...emptyState(), exams: [exam(T0 + 1), exam(T0)] };
    expect(mergeState(local, remote).exams).toEqual([exam(T0 + 2), exam(T0 + 1), exam(T0)]);
  });

  it("keeps only the ten newest exam results", () => {
    const local: State = { ...emptyState(), exams: [1, 3, 5, 7, 9, 11].map((n) => exam(n)) };
    const remote: State = { ...emptyState(), exams: [2, 4, 6, 8, 10, 12].map((n) => exam(n)) };
    expect(mergeState(local, remote).exams.map((e) => e.at)).toEqual([
      12, 11, 10, 9, 8, 7, 6, 5, 4, 3,
    ]);
  });

  it("unites the read lessons", () => {
    const local: State = { ...emptyState(), read: ["s/a", "s/b"] };
    const remote: State = { ...emptyState(), read: ["s/b", "s/c"] };
    expect(mergeState(local, remote).read).toEqual(["s/a", "s/b", "s/c"]);
  });

  it("takes theme and language from the side that changed them last", () => {
    const early: State = { ...emptyState(), theme: "dark", lang: "uk", prefsAt: T0 };
    const late: State = { ...emptyState(), theme: "light", lang: "en", prefsAt: T0 + 1 };
    const expected = { theme: "light", lang: "en", prefsAt: T0 + 1 };
    expect(mergeState(early, late)).toMatchObject(expected);
    expect(mergeState(late, early)).toMatchObject(expected);
  });

  it("keeps a chosen theme and language over untouched ones when neither is dated", () => {
    const chosen: State = { ...emptyState(), theme: "dark", lang: "en" };
    expect(mergeState(emptyState(), chosen)).toMatchObject({ theme: "dark", lang: "en" });
    expect(mergeState(chosen, emptyState())).toMatchObject({ theme: "dark", lang: "en" });
  });

  it("takes the course from the side that chose it last", () => {
    const early: State = { ...emptyState(), course: 2, courseAt: T0 };
    const late: State = { ...emptyState(), course: null, courseAt: T0 + 1 };
    expect(mergeState(early, late)).toMatchObject({ course: null, courseAt: T0 + 1 });
    expect(mergeState(late, early)).toMatchObject({ course: null, courseAt: T0 + 1 });
  });

  it("does not let a later theme change bring an old course back", () => {
    const stale: State = {
      ...emptyState(),
      course: 1,
      courseAt: T0,
      theme: "dark",
      prefsAt: T0 + 9,
    };
    const fresh: State = { ...emptyState(), course: 2, courseAt: T0 + 1 };
    expect(mergeState(stale, fresh)).toMatchObject({ course: 2, theme: "dark" });
  });

  it("prefers a course to a skip or to none, when neither is dated", () => {
    const skipped: State = { ...emptyState(), course: null };
    const chosen: State = { ...emptyState(), course: 4, courseAt: T0 };
    expect(mergeState(skipped, chosen).course).toBe(4);
    expect(mergeState(chosen, skipped).course).toBe(4);
    expect(mergeState(skipped, emptyState()).course).toBeNull();
    expect(mergeState(emptyState(), skipped).course).toBeNull();
    expect(mergeState(emptyState(), emptyState()).course).toBeUndefined();
  });

  it("keeps this device's unfinished test", () => {
    const mine = newSession("topic", { uk: "x" }, ["a"], T0);
    const theirs = newSession("topic", { uk: "y" }, ["b"], T0 + 1);
    const remote: State = { ...emptyState(), session: theirs };
    expect(mergeState({ ...emptyState(), session: mine }, remote).session).toEqual(mine);
    expect(mergeState(emptyState(), remote).session).toBeNull();
  });

  it("does not change its arguments", () => {
    const local = recordAnswer(emptyState(), "a", true, T0);
    const remote = recordAnswer(emptyState(), "b", true, T0);
    const copies = structuredClone([local, remote]);
    mergeState(local, remote);
    expect([local, remote]).toEqual(copies);
  });
});

describe("applyReset", () => {
  const RESET = T0 + DAY;
  const title = { uk: "Тема" };

  const before: State = {
    ...recordAnswer(emptyState(), "a", true, T0, 500),
    session: newSession("topic", title, ["b"], T0),
    exams: [exam(T0)],
    read: ["s/a"],
    theme: "dark",
    lang: "en",
    prefsAt: T0,
  };

  it("drops everything recorded before the reset and keeps theme and language", () => {
    expect(applyReset(before, RESET)).toEqual({
      ...emptyState(),
      theme: "dark",
      lang: "en",
      prefsAt: T0,
      resetAt: RESET,
    });
  });

  it("keeps what was recorded after the reset", () => {
    const later = recordAnswer(before, "c", false, RESET + DAY, 700);
    const state: State = {
      ...later,
      session: newSession("topic", title, ["d"], RESET + 1),
      exams: [exam(RESET + 1), exam(T0)],
    };
    expect(applyReset(state, RESET)).toMatchObject({
      q: { c: later.q.c },
      days: { [dayKey(RESET + DAY)]: { n: 1, ok: 0, ms: 700 } },
      session: state.session,
      exams: [exam(RESET + 1)],
    });
  });

  it("counts the day of the reset again from the answers given after it", () => {
    const early = recordAnswer(emptyState(), "a", true, RESET - 1000, 500);
    const state = recordAnswer(early, "b", true, RESET + 1000, 500);
    expect(applyReset(state, RESET).days).toEqual({ [dayKey(RESET)]: { n: 1, ok: 1, ms: 0 } });
    expect(applyReset(early, RESET).days).toEqual({});
  });

  it("applies one reset only once", () => {
    const done: State = { ...before, resetAt: RESET };
    expect(applyReset(done, RESET)).toBe(done);
    expect(applyReset(done, RESET + DAY).q).toEqual({});
  });
});
