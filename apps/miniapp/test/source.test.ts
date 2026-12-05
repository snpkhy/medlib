import { describe, expect, it } from "vitest";
import { contentSource, parseApiUrl } from "../src/lib/source";

describe("parseApiUrl", () => {
  it("is off when empty", () => {
    expect(parseApiUrl(undefined)).toBeNull();
    expect(parseApiUrl("  ")).toBeNull();
  });

  it("accepts https and drops the trailing slash", () => {
    expect(parseApiUrl("https://api.example.com/")).toBe("https://api.example.com");
    expect(parseApiUrl(" https://example.com/content/ ")).toBe("https://example.com/content");
  });

  it("accepts http only on localhost", () => {
    expect(parseApiUrl("http://localhost:8788")).toBe("http://localhost:8788");
    expect(() => parseApiUrl("http://api.example.com")).toThrow(/https/);
  });

  it("refuses values that are not a plain address", () => {
    expect(() => parseApiUrl("api.example.com")).toThrow(/not a URL/);
    expect(() => parseApiUrl("https://api.example.com/?x=1")).toThrow();
    expect(() => parseApiUrl("https://user@api.example.com")).toThrow();
  });
});

describe("contentSource", () => {
  it("reads the content API when it is configured", () => {
    const source = contentSource("https://api.example.com");
    expect(source.kind).toBe("api");
    expect(source.catalog).toBe("https://api.example.com/v1/catalog");
    expect(source.topic("anatomy", "topic22a")).toBe(
      "https://api.example.com/v1/topics/anatomy/topic22a",
    );
    expect(source.media("ab.png")).toBe("https://api.example.com/v1/media/ab.png");
  });

  it("falls back to the files shipped with the app", () => {
    const source = contentSource(null);
    expect(source.kind).toBe("static");
    expect(source.catalog).toBe("data/index.json");
    expect(source.topic("anatomy", "topic1")).toBe("data/anatomy/topic1.json");
  });
});
