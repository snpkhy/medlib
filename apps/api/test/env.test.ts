import { describe, expect, it } from "vitest";
import { parseConfig, parseMeConfig } from "../src/env";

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
      access: { teamDomain: "https://t.cloudflareaccess.com", aud: "x", serviceTokens: new Map() },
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

  it("reads service tokens as Client ID = email pairs", () => {
    const config = parseConfig({
      DB,
      ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com",
      ACCESS_AUD: "x",
      OWNER_EMAIL: "owner@example.com",
      ACCESS_SERVICE_TOKENS: " abc.access = MCP@Example.com , def.access=ci@example.com,",
    });
    expect(config.access?.serviceTokens).toEqual(
      new Map([
        ["abc.access", "mcp@example.com"],
        ["def.access", "ci@example.com"],
      ]),
    );
  });

  it("refuses malformed or duplicate service tokens, and service tokens without Access", () => {
    const access = {
      DB,
      ACCESS_TEAM_DOMAIN: "https://t.cloudflareaccess.com",
      ACCESS_AUD: "x",
      OWNER_EMAIL: "owner@example.com",
    };
    for (const bad of ["abc.access", "abc.access=nobody", "=a@example.com", "a b=a@example.com"]) {
      expect(() => parseConfig({ ...access, ACCESS_SERVICE_TOKENS: bad })).toThrow(/pairs/);
    }
    expect(() =>
      parseConfig({ ...access, ACCESS_SERVICE_TOKENS: "a=x@example.com,a=y@example.com" }),
    ).toThrow(/twice/);
    expect(() => parseConfig({ DB, ACCESS_SERVICE_TOKENS: "a=x@example.com" })).toThrow(
      /needs Access/,
    );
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

describe("parseMeConfig", () => {
  it("is off without a bot token and has no origins by default", () => {
    expect(parseMeConfig({ DB })).toEqual({ botToken: null, origins: [] });
    expect(parseMeConfig({ DB, BOT_TOKEN: " " })).toEqual({ botToken: null, origins: [] });
  });

  it("reads the bot token and a comma-separated list of origins", () => {
    expect(
      parseMeConfig({
        DB,
        BOT_TOKEN: " 1:abc ",
        APP_ORIGINS: "https://medlib.pages.dev/, http://localhost:5173",
      }),
    ).toEqual({
      botToken: "1:abc",
      origins: ["https://medlib.pages.dev", "http://localhost:5173"],
    });
  });

  it("refuses an origin that is not https or local http", () => {
    expect(() => parseMeConfig({ DB, APP_ORIGINS: "http://medlib.example" })).toThrow(
      /APP_ORIGINS/,
    );
    expect(() => parseMeConfig({ DB, APP_ORIGINS: "*" })).toThrow(/APP_ORIGINS/);
    expect(() => parseMeConfig({ DB, APP_ORIGINS: "https://a.example/path" })).toThrow(
      /APP_ORIGINS/,
    );
  });

  it("lower-cases origins, as browsers send them", () => {
    expect(parseMeConfig({ DB, APP_ORIGINS: "https://MedLib.Pages.dev" }).origins).toEqual([
      "https://medlib.pages.dev",
    ]);
  });
});
