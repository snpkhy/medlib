import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { plural } from "../src/lib/format";
import type { Catalog, ModelMeta, ModelPart, TopicData } from "../src/lib/types";
import { examSubjects, loc, topicQids } from "../src/lib/types";

const publicDir = path.join(import.meta.dirname, "..", "public");
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(publicDir, file), "utf8"));

describe("imported question data", () => {
  const catalog = read<Catalog>("data/index.json");

  it("lists the subjects in order, each with a name in both languages", () => {
    expect(catalog.subjects.map((s) => s.id)).toEqual([
      "anatomy",
      "chemistry",
      "biology",
      "english",
      "histology",
      "latin",
      "physics",
    ]);
    for (const s of catalog.subjects) {
      expect(s.name.uk).toBeTruthy();
      expect(s.name.en).toBeTruthy();
    }
  });

  it("has two exams that draw from known subjects", () => {
    expect(catalog.exams.map((e) => e.id)).toEqual(["step1", "step2"]);
    const known = new Set(catalog.subjects.map((s) => s.id));
    for (const e of catalog.exams) {
      expect(e.name.uk).toBeTruthy();
      expect(e.name.en).toBeTruthy();
      for (const id of e.subjects) expect(known.has(id)).toBe(true);
    }
    const [step1] = catalog.exams;
    expect(step1 && examSubjects(catalog, step1).some((s) => s.topics.length > 0)).toBe(true);
  });

  it("has at least one subject with questions", () => {
    expect(catalog.subjects.some((s) => s.topics.length > 0)).toBe(true);
  });

  it("every topic file matches the catalog and every question is well-formed", () => {
    const ids = new Set<string>();
    for (const subject of catalog.subjects) {
      for (const meta of subject.topics) {
        const topic = read<TopicData>(`data/${subject.id}/${meta.id}.json`);
        expect(topic.questions.map((q) => q.id)).toEqual(topicQids(subject.id, meta));
        for (const q of topic.questions) {
          expect(ids.has(q.id)).toBe(false);
          ids.add(q.id);
          expect(q.q.length).toBeGreaterThan(0);
          expect(q.o.length).toBeGreaterThanOrEqual(2);
          expect(q.e.length).toBe(q.o.length);
          expect(q.a).toBeGreaterThanOrEqual(0);
          expect(q.a).toBeLessThan(q.o.length);
          if (q.en) {
            expect(q.en.o.length).toBe(q.o.length);
            expect(q.en.e.length).toBe(q.o.length);
          }
        }
      }
    }
  });
});

describe("3D atlas data", () => {
  const { models } = read<{ models: ModelMeta[] }>("models/index.json");

  it("every model has a file, bilingual title and named parts", () => {
    expect(models.length).toBeGreaterThan(0);
    for (const m of models) {
      expect(existsSync(path.join(publicDir, "models", `${m.id}.glb`))).toBe(true);
      expect(loc(m.title, "uk")).not.toBe("");
      expect(m.title.en).toBeTruthy();
      const { parts } = read<{ parts: ModelPart[] }>(`models/${m.id}.json`);
      expect(parts.length).toBe(m.parts);
      expect(new Set(parts.map((p) => p.id)).size).toBe(parts.length);
      for (const p of parts) {
        expect(p.la && p.uk && p.en).toBeTruthy();
        expect(m.types).toContain(p.type);
      }
    }
  });
});

describe("loc", () => {
  it("falls back to Ukrainian when there is no English text", () => {
    expect(loc({ uk: "Тема", en: "Topic" }, "en")).toBe("Topic");
    expect(loc({ uk: "Тема" }, "en")).toBe("Тема");
    expect(loc("рядок", "en")).toBe("рядок");
  });
});

describe("plural", () => {
  const forms = ["питання", "питання", "питань"] as const;
  it("picks the Ukrainian form", () => {
    expect(plural(1, forms)).toBe("питання");
    expect(plural(3, forms)).toBe("питання");
    expect(plural(5, forms)).toBe("питань");
    expect(plural(11, forms)).toBe("питань");
    expect(plural(21, ["день", "дні", "днів"])).toBe("день");
    expect(plural(12, ["день", "дні", "днів"])).toBe("днів");
  });
});
