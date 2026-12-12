import { describe, expect, it } from "vitest";
import { DEFAULT_API_URL, parseConfig } from "../src/config";

describe("parseConfig", () => {
  it("defaults to the local API without a token", () => {
    expect(parseConfig({})).toEqual({ apiUrl: DEFAULT_API_URL, token: null });
  });

  it("takes an https API with a service token", () => {
    expect(
      parseConfig({
        MEDLIB_API_URL: "https://api.example.com/",
        CF_ACCESS_CLIENT_ID: " id.access ",
        CF_ACCESS_CLIENT_SECRET: "secret",
      }),
    ).toEqual({ apiUrl: "https://api.example.com", token: { id: "id.access", secret: "secret" } });
  });

  it("refuses plain http except on localhost", () => {
    expect(() => parseConfig({ MEDLIB_API_URL: "http://api.example.com" })).toThrow(/https/);
    expect(parseConfig({ MEDLIB_API_URL: "http://127.0.0.1:8788" }).apiUrl).toBe(
      "http://127.0.0.1:8788",
    );
  });

  it("refuses a URL with a path or not a URL", () => {
    expect(() => parseConfig({ MEDLIB_API_URL: "https://api.example.com/v1" })).toThrow(/origin/);
    expect(() => parseConfig({ MEDLIB_API_URL: "api.example.com" })).toThrow(/not a URL/);
  });

  it("refuses half a token", () => {
    expect(() =>
      parseConfig({ MEDLIB_API_URL: "https://api.example.com", CF_ACCESS_CLIENT_ID: "id" }),
    ).toThrow(/together/);
  });

  it("never sends the token over plain http", () => {
    expect(() =>
      parseConfig({ CF_ACCESS_CLIENT_ID: "id", CF_ACCESS_CLIENT_SECRET: "secret" }),
    ).toThrow(/https/);
  });
});
