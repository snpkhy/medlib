import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/env";

const DB = {} as D1Database;

describe("parseConfig", () => {
  it("turns the admin off when Access is not set", () => {
    expect(parseConfig({ DB })).toEqual({ access: null, devEditor: null, owner: null });
    expect(parseConfig({ DB, ACCESS_TEAM_DOMAIN: " ", ACCESS_AUD: "" })).toEqual({
      access: null,
      devEditor: null,
      owner: null,
    });
  });

  it("reads the local dev editor when Access is not set", () => {
    expect(parseConfig({ DB, DEV_EDITOR_EMAIL: " me@example.com " })).toEqual({
      access: null,
      devEditor: "me@example.com",
      owner: null,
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
      parseConfig({
        DB,
        ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com/",
        ACCESS_AUD: "x",
        OWNER_EMAIL: " Owner@Example.com ",
      }),
    ).toEqual({
      access: { teamDomain: "https://t.cloudflareaccess.com", aud: "x" },
      devEditor: null,
      owner: "owner@example.com",
    });
  });

  it("needs an owner with Access, and real email addresses", () => {
    const access = { DB, ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com", ACCESS_AUD: "x" };
    expect(() => parseConfig(access)).toThrow(/OWNER_EMAIL must be set/);
    expect(() => parseConfig({ ...access, OWNER_EMAIL: "nobody" })).toThrow(/not an email/);
    expect(() => parseConfig({ DB, DEV_EDITOR_EMAIL: "dev@localhost" })).toThrow(/not an email/);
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
