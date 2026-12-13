import { describe, expect, it } from "vitest";
import {
  advance,
  answerCurrent,
  chooseCourse,
  DAY_MS,
  dayKey,
  dueIds,
  EXAM_MS_PER_QUESTION,
  emptyState,
  finish,
  isFinished,
  MAX_BOX,
  mistakeIds,
  newSession,
  optionOrder,
  parseState,
  recordAnswer,
  resetProgress,
  type State,
  sessionScore,
  setPrefs,
  skipCourse,
  streak,
  tally,
  timeLeft,
  topicRun,
  totals,
} from "../src/lib/progress";

const T0 = new Date(2026, 10, 28, 10, 0, 0).getTime();

describe("recordAnswer", () => {
  it("moves a question up a box on each correct answer and schedules it later", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    expect(s.q.a).toMatchObject({ c: 1, w: 0, ok: true, box: 1, due: T0 + DAY_MS });
    s = recordAnswer(s, "a", true, T0);
    expect(s.q.a).toMatchObject({ c: 2, box: 2, due: T0 + 3 * DAY_MS });
  });

  it("caps the box", () => {
    let s = emptyState();
    for (let i = 0; i < 20; i++) s = recordAnswer(s, "a", true, T0);
    expect(s.q.a?.box).toBe(MAX_BOX);
  });

  it("resets the box on a wrong answer", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    s = recordAnswer(s, "a", false, T0 + 5);
    expect(s.q.a).toMatchObject({ c: 1, w: 1, ok: false, box: 0, due: T0 + 5 });
  });

  it("accumulates daily stats", () => {
    let s = recordAnswer(emptyState(), "a", true, T0, 1000);
    s = recordAnswer(s, "b", false, T0, 2500);
    expect(s.days[dayKey(T0)]).toEqual({ n: 2, ok: 1, ms: 3500 });
    expect(totals(s)).toEqual({ answers: 2, correct: 1, ms: 3500 });
  });

  it("does not mutate the previous state", () => {
    const before = emptyState();
    recordAnswer(before, "a", true, T0);
    expect(before.q).toEqual({});
  });
});

describe("queues", () => {
  it("mistakes: last answer wrong, most recent first; fixed ones leave", () => {
    let s = recordAnswer(emptyState(), "a", false, T0);
    s = recordAnswer(s, "b", false, T0 + 10);
    s = recordAnswer(s, "c", true, T0 + 20);
    expect(mistakeIds(s)).toEqual(["b", "a"]);
    s = recordAnswer(s, "b", true, T0 + 30);
    expect(mistakeIds(s)).toEqual(["a"]);
  });

  it("due: only correct answers whose time has come, most overdue first", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    s = recordAnswer(s, "b", true, T0 - DAY_MS);
    s = recordAnswer(s, "c", false, T0 - 5 * DAY_MS);
    expect(dueIds(s, T0)).toEqual(["b"]);
    expect(dueIds(s, T0 + DAY_MS)).toEqual(["b", "a"]);
  });
});

describe("tally and topicRun", () => {
  const ids = ["a", "b", "c"];

  it("counts by last answer", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    s = recordAnswer(s, "b", false, T0);
    expect(tally(s, ids)).toEqual({ total: 3, answered: 2, correct: 1 });
  });

  it("runs unanswered questions first, then the whole topic again", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    expect(topicRun(s, ids)).toEqual(["b", "c"]);
    s = recordAnswer(recordAnswer(s, "b", true, T0), "c", false, T0);
    expect(topicRun(s, ids)).toEqual(ids);
  });
});

describe("streak", () => {
  it("counts consecutive days ending today", () => {
    let s = recordAnswer(emptyState(), "a", true, T0);
    s = recordAnswer(s, "a", true, T0 - DAY_MS);
    s = recordAnswer(s, "a", true, T0 - 2 * DAY_MS);
    s = recordAnswer(s, "a", true, T0 - 4 * DAY_MS);
    expect(streak(s, T0)).toBe(3);
  });

  it("keeps yesterday's streak alive until today ends", () => {
    const s = recordAnswer(emptyState(), "a", true, T0 - DAY_MS);
    expect(streak(s, T0)).toBe(1);
    expect(streak(s, T0 + DAY_MS)).toBe(0);
  });
});

describe("sessions", () => {
  it("records answers, advances and finishes", () => {
    let s: State = { ...emptyState(), session: newSession("topic", { uk: "T" }, ["a", "b"], T0) };
    s = answerCurrent(s, true, T0, 1000);
    // A second answer to the same question is ignored.
    s = answerCurrent(s, false, T0, 1000);
    expect(s.session?.results).toEqual([1, null]);
    expect(s.q.a?.c).toBe(1);

    s = advance(s, T0);
    s = answerCurrent(s, false, T0, 500);
    s = advance(s, T0);
    const session = s.session;
    if (!session) throw new Error("no session");
    expect(isFinished(session)).toBe(true);
    expect(sessionScore(session)).toEqual({ answered: 2, correct: 1 });
    expect(session.ms).toBe(1500);
    // Advancing a finished session is a no-op.
    expect(advance(s, T0)).toBe(s);
    // Study sessions are not recorded as exams.
    expect(s.exams).toEqual([]);
  });

  it("exam: limited time, result stored when it ends", () => {
    let s: State = {
      ...emptyState(),
      session: newSession("exam", { uk: "E" }, ["a", "b", "c"], T0),
    };
    expect(s.session?.exam).toEqual({ durationMs: 3 * EXAM_MS_PER_QUESTION });
    if (!s.session) throw new Error("no session");
    expect(timeLeft(s.session, T0 + 60_000)).toBe(2 * 60_000);
    expect(timeLeft(s.session, T0 + 10 * 60_000)).toBe(0);

    s = answerCurrent(s, true, T0 + 1000, 1000);
    s = advance(s, T0 + 1000);
    expect(s.exams).toEqual([]);
    // Handed in early: the two remaining questions stay unanswered.
    s = finish(s, T0 + 5000);
    expect(s.session && isFinished(s.session)).toBe(true);
    expect(s.exams).toEqual([{ at: T0 + 5000, total: 3, correct: 1, ms: 5000 }]);
    // Finishing twice does not add a second record.
    expect(finish(s, T0 + 6000)).toBe(s);
  });

  it("exam: the result remembers which exam it was", () => {
    let s: State = {
      ...emptyState(),
      session: newSession("exam", { uk: "E" }, ["a"], T0, "step2"),
    };
    expect(s.session?.exam?.id).toBe("step2");
    s = finish(s, T0 + 2000);
    expect(s.exams).toEqual([{ exam: "step2", at: T0 + 2000, total: 1, correct: 0, ms: 2000 }]);
  });

  it("study sessions have no time limit", () => {
    const session = newSession("topic", { uk: "T" }, ["a"], T0);
    expect(session.exam).toBeUndefined();
    expect(timeLeft(session, T0 + 1e12)).toBe(Number.POSITIVE_INFINITY);
  });

  it("option order is a stable permutation per session and question", () => {
    const a = optionOrder("s1", "q1", 5);
    expect(optionOrder("s1", "q1", 5)).toEqual(a);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4]);
    const others = ["q2", "q3", "q4", "q5"].map((q) => optionOrder("s1", q, 5).join());
    expect(others.some((o) => o !== a.join())).toBe(true);
  });
});

describe("parseState", () => {
  it("falls back to an empty state on garbage", () => {
    expect(parseState(null)).toEqual(emptyState());
    expect(parseState("{oops")).toEqual(emptyState());
    expect(parseState('{"v":2}')).toEqual(emptyState());
    expect(parseState("null")).toEqual(emptyState());
  });

  it("upgrades a state saved by the first version", () => {
    const old = {
      v: 1,
      q: {},
      days: {},
      theme: "dark",
      session: { ...newSession("topic", { uk: "x" }, ["a"], T0), title: "Стара тема" },
    };
    const s = parseState(JSON.stringify(old));
    expect(s.session?.title).toEqual({ uk: "Стара тема" });
    expect(s.exams).toEqual([]);
    expect(s.lang).toBeNull();
    expect(s.theme).toBe("dark");
  });

  it("loads progress saved before resets were dated, and drops a broken date", () => {
    const old = recordAnswer(emptyState(), "a", true, T0);
    expect(parseState(JSON.stringify(old))).toEqual(old);
    expect(parseState(JSON.stringify({ ...old, resetAt: T0 }))).toEqual({ ...old, resetAt: T0 });
    expect(parseState(JSON.stringify({ ...old, resetAt: "yesterday" }))).toEqual(old);
  });

  it("round-trips", () => {
    const s = recordAnswer(emptyState(), "a", true, T0);
    expect(parseState(JSON.stringify(s))).toEqual(s);
  });
});

describe("preferences", () => {
  it("dates a change of theme or language", () => {
    const dark = setPrefs(emptyState(), { theme: "dark" }, T0);
    expect(dark).toMatchObject({ theme: "dark", prefsAt: T0 });
    expect(setPrefs(dark, { lang: "en" }, T0 + 1)).toMatchObject({
      theme: "dark",
      lang: "en",
      prefsAt: T0 + 1,
    });
  });

  it("does not date a choice that changes nothing", () => {
    const dark = setPrefs(emptyState(), { theme: "dark" }, T0);
    expect(setPrefs(dark, { theme: "dark" }, T0 + 1)).toBe(dark);
  });

  it("a reset forgets the progress but keeps theme, language and their date", () => {
    const used = recordAnswer(setPrefs(emptyState(), { theme: "dark" }, T0), "a", true, T0);
    expect(resetProgress(used)).toEqual({ ...emptyState(), theme: "dark", prefsAt: T0 });
  });

  it("loads a state saved before preferences were dated", () => {
    const previous = {
      ...recordAnswer(emptyState(), "a", true, T0),
      theme: "dark",
      lang: "en",
      read: ["s/a"],
    };
    const s = parseState(JSON.stringify(previous));
    expect(s).toEqual(previous);
    expect(s.prefsAt).toBeUndefined();
  });

  it("drops a broken preferences date", () => {
    const s = parseState(JSON.stringify({ ...emptyState(), prefsAt: "yesterday" }));
    expect(s.prefsAt).toBeUndefined();
  });
});

describe("course", () => {
  it("dates a chosen course, apart from theme and language", () => {
    const third = chooseCourse(emptyState(), 3, T0);
    expect(third).toEqual({ ...emptyState(), course: 3, courseAt: T0 });
    expect(chooseCourse(third, 3, T0 + 1)).toBe(third);
    expect(chooseCourse(third, null, T0 + 1)).toMatchObject({ course: null, courseAt: T0 + 1 });
  });

  it("does not date a skip", () => {
    expect(skipCourse(emptyState())).toEqual({ ...emptyState(), course: null });
  });

  it("survives a reset", () => {
    const used = recordAnswer(chooseCourse(emptyState(), 2, T0), "a", true, T0);
    expect(resetProgress(used)).toEqual({ ...emptyState(), course: 2, courseAt: T0 });
    expect(resetProgress(skipCourse(used)).course).toBe(2);
    expect(resetProgress(skipCourse(emptyState()))).toEqual({ ...emptyState(), course: null });
  });

  it("loads progress saved before courses as not asked yet", () => {
    const old = recordAnswer(emptyState(), "a", true, T0);
    const s = parseState(JSON.stringify(old));
    expect(s).toEqual(old);
    expect("course" in s).toBe(false);
  });

  it("round-trips a choice and a skip, and drops broken values", () => {
    for (const s of [chooseCourse(emptyState(), 6, T0), skipCourse(emptyState())]) {
      expect(parseState(JSON.stringify(s))).toEqual(s);
    }
    for (const course of [0, 7, 2.5, "3"]) {
      const s = parseState(JSON.stringify({ ...emptyState(), course, courseAt: "today" }));
      expect(s).toEqual(emptyState());
    }
  });
});
