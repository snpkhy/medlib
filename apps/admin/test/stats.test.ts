import type { Catalog } from "@medlib/shared";
import { describe, expect, it } from "vitest";
import { catalogStats, initialOf } from "../src/lib/stats";

const topic = (id: string, ns: string[]) => ({ id, num: "", title: { uk: id }, ns });

describe("catalogStats", () => {
  it("counts subjects, topics, questions and exams", () => {
    const catalog = {
      subjects: [
        { id: "a", name: { uk: "A" }, topics: [topic("t1", ["1", "2"]), topic("t2", ["1"])] },
        { id: "b", name: { uk: "B" }, topics: [] },
      ],
      exams: [{ id: "krok1", name: { uk: "КРОК 1" }, subjects: ["a"] }],
    } as unknown as Catalog;
    expect(catalogStats(catalog)).toEqual({ subjects: 2, topics: 2, questions: 3, exams: 1 });
  });

  it("is all zeros for an empty catalog", () => {
    expect(catalogStats({ subjects: [], exams: [] })).toEqual({
      subjects: 0,
      topics: 0,
      questions: 0,
      exams: 0,
    });
  });
});

describe("initialOf", () => {
  it("takes the first letter of the address", () => {
    expect(initialOf("owner@example.com")).toBe("O");
    expect(initialOf("  іра@example.com")).toBe("І");
    expect(initialOf("")).toBe("?");
  });
});
