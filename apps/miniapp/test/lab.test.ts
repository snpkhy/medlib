import { describe, expect, it } from "vitest";
import { labParent } from "../src/lib/lab";

describe("labParent", () => {
  it("sends a section back to the Lab menu", () => {
    expect(labParent("/lab/atlas")).toBe("/lab");
    expect(labParent("/lab/calc")).toBe("/lab");
    expect(labParent("/lab/ecg")).toBe("/lab");
  });

  it("sends a model or a calculator back to its list", () => {
    expect(labParent("/lab/atlas/t01")).toBe("/lab/atlas");
    expect(labParent("/lab/calc/bmi")).toBe("/lab/calc");
    expect(labParent("/lab/ext/0123")).toBe("/lab/ext");
  });

  it("sends the Sketchfab list back to the atlas it is opened from", () => {
    expect(labParent("/lab/ext")).toBe("/lab/atlas");
  });

  it("ignores the menu itself and other tabs", () => {
    expect(labParent("/lab")).toBeNull();
    expect(labParent("/subjects/anatomy")).toBeNull();
  });
});
