import { describe, expect, it } from "vitest";
import { type Browse, decodeBrowse, deliverData, encodeBrowse } from "../src/lib/callback";

const bytes = (s: string) => new TextEncoder().encode(s).length;

describe("browse callback data", () => {
  it.each<[string, Browse]>([
    ["course 7", { level: "subjects", course: 7 }],
    ["course 0", { level: "subjects", course: 0 }],
    ["subject 0", { level: "types", course: 1, subjectId: 0 }],
    ["fractional subject", { level: "types", course: 1, subjectId: 1.5 }],
    ["unsafe subject", { level: "types", course: 1, subjectId: 2 ** 53 }],
    ["negative page", { level: "materials", course: 1, subjectId: 1, type: null, page: -1 }],
    ["fractional page", { level: "materials", course: 1, subjectId: 1, type: null, page: 0.5 }],
    ["page 1000000", { level: "materials", course: 1, subjectId: 1, type: null, page: 1_000_000 }],
  ])("refuses to encode %s, which decodeBrowse would reject", (_name, browse) => {
    expect(() => encodeBrowse(browse)).toThrow();
  });

  it("rejects a subject id too large for a safe integer", () => {
    expect(decodeBrowse("b:c1:s9007199254740992")).toBeNull();
    expect(decodeBrowse("b:c1:s9007199254740991")).toEqual({
      level: "types",
      course: 1,
      subjectId: 9007199254740991,
    });
  });

  it.each<[Browse, string]>([
    [{ level: "courses" }, "b"],
    [{ level: "subjects", course: 2 }, "b:c2"],
    [{ level: "subjects", course: null }, "b:c0"],
    [{ level: "types", course: 2, subjectId: 5 }, "b:c2:s5"],
    [
      { level: "materials", course: 2, subjectId: 5, type: "lecture", page: 1 },
      "b:c2:s5:tlecture:p1",
    ],
    [{ level: "materials", course: null, subjectId: 5, type: null, page: 0 }, "b:c0:s5:t-:p0"],
  ])("encodes %j as %s and back", (browse, data) => {
    expect(encodeBrowse(browse)).toBe(data);
    expect(decodeBrowse(data)).toEqual(browse);
  });

  it.each([
    "",
    "b:",
    "b:c7",
    "b:c-1",
    "b:c2:s",
    "b:c2:s0",
    "b:c2:s5:tvideo:p0",
    "b:c2:s5:tlecture",
    "b:c2:s5:tlecture:p-1",
    "b:c2:s5:tlecture:p1:x",
    "d:5",
    `b:c2:s5:tlecture:p${"9".repeat(60)}`,
  ])("rejects %j", (data) => {
    expect(decodeBrowse(data)).toBeNull();
  });

  it("fits the largest values into Telegram's 64 bytes", () => {
    const data = encodeBrowse({
      level: "materials",
      course: 6,
      subjectId: Number.MAX_SAFE_INTEGER,
      type: "study_guide",
      page: 99_999,
    });
    expect(bytes(data)).toBeLessThanOrEqual(64);
    expect(decodeBrowse(data)).not.toBeNull();
  });

  it("encodes delivery of a material", () => {
    expect(deliverData(123)).toBe("d:123");
  });
});
