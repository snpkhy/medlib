import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/env";

const DB = {} as D1Database;

describe("parseConfig", () => {
  it("turns the admin off when Access is not set", () => {
    expect(parseConfig({ DB })).toEqual({ access: null, devEditor: null });
    expect(parseConfig({ DB, ACCESS_TEAM_DOMAIN: " ", ACCESS_AUD: "" })).toEqual({
      access: null,
      devEditor: null,
    });
  });

  it("reads the local dev editor when Access is not set", () => {
    expect(parseConfig({ DB, DEV_EDITOR_EMAIL: " me@example.com " })).toEqual({
      access: null,
      devEditor: "me@example.com",
    });
  });

  it("refuses the dev editor next to Access", () => {
    expect(() =>
      parseConfig({
        DB,
        ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com",
        ACCESS_AUD: "x",
        DEV_EDITOR_EMAIL: "me@example.com",
      }),
    ).toThrow(/local development/);
  });

  it("reads Access settings and drops a trailing slash", () => {
    expect(
      parseConfig({ DB, ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com/", ACCESS_AUD: "x" }),
    ).toEqual({
      access: { teamDomain: "https://t.cloudflareaccess.com", aud: "x" },
      devEditor: null,
    });
  });

  it("refuses half a configuration", () => {
    expect(() => parseConfig({ DB, ACCESS_AUD: "x" })).toThrow(/set together/);
  });

  it("refuses a team domain that is not an https origin", () => {
    expect(() =>
      parseConfig({ DB, ACCESS_TEAM_DOMAIN: "http://t.example", ACCESS_AUD: "x" }),
    ).toThrow(/https/);
  });
});
