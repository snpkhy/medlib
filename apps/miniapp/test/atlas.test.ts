import { describe, expect, it } from "vitest";
import { atlasGroup, groupModels, isAtlasGroup } from "../src/lib/atlas";
import type { ModelMeta } from "../src/lib/types";

const model = (id: string): ModelMeta => ({
  id,
  title: { uk: id },
  parts: 1,
  types: ["bone"],
  bytes: 1,
});

describe("atlas groups", () => {
  it("puts each model in its course section", () => {
    expect(atlasGroup("t01")).toBe("bones");
    expect(atlasGroup("t09")).toBe("bones");
    expect(atlasGroup("t10")).toBe("joints");
    expect(atlasGroup("t12")).toBe("joints");
    expect(atlasGroup("t13")).toBe("muscles");
    expect(atlasGroup("t20")).toBe("muscles");
  });

  it("keeps an unknown id among the bones instead of losing it", () => {
    expect(atlasGroup("x1")).toBe("bones");
  });

  it("groups a list and keeps the order", () => {
    const groups = groupModels(["t13", "t01", "t10", "t02"].map(model));
    expect(groups.bones.map((m) => m.id)).toEqual(["t01", "t02"]);
    expect(groups.joints.map((m) => m.id)).toEqual(["t10"]);
    expect(groups.muscles.map((m) => m.id)).toEqual(["t13"]);
    expect(groupModels([])).toEqual({ bones: [], joints: [], muscles: [] });
  });

  it("checks a group name", () => {
    expect(isAtlasGroup("joints")).toBe(true);
    expect(isAtlasGroup("organs")).toBe(false);
    expect(isAtlasGroup(undefined)).toBe(false);
  });
});
