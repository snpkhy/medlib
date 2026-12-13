import { describe, expect, it } from "vitest";
import { type Browse, decodeBrowse, deliverData, encodeBrowse } from "../src/lib/callback";

const bytes = (s: string) => new TextEncoder().encode(s).length;

describe("browse callback data", () => {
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
