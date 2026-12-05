import { describe, expect, it } from "vitest";
import * as entry from "../src/index";

describe("entry module", () => {
  it("exports only the default handler, as workerd requires", () => {
    expect(Object.keys(entry)).toEqual(["default"]);
  });
});
