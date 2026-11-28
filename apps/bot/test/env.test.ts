import { describe, expect, it } from "vitest";
import { type Env, parseConfig } from "../src/env";

const base = {
  BOT_TOKEN: "t",
  WEBHOOK_SECRET: "s",
  CHANNEL_ID: "-1001234567890",
  ADMIN_IDS: " 1, 2 ,,3 ",
  PROTECT_CONTENT: "TRUE",
  MEMBERSHIP_TTL_SECONDS: "60",
  DB: {} as D1Database,
} satisfies Env;

describe("parseConfig", () => {
  it("parses all fields", () => {
    const c = parseConfig(base);
    expect(c.channelId).toBe(-1001234567890);
    expect([...c.adminIds]).toEqual([1, 2, 3]);
    expect(c.protectContent).toBe(true);
    expect(c.membershipTtlSeconds).toBe(60);
  });

  it("defaults TTL to 3600 and protectContent to false", () => {
    const c = parseConfig({ ...base, MEMBERSHIP_TTL_SECONDS: "", PROTECT_CONTENT: "no" });
    expect(c.membershipTtlSeconds).toBe(3600);
    expect(c.protectContent).toBe(false);
  });

  it("parses the optional Mini App URL", () => {
    expect(parseConfig(base).miniAppUrl).toBeNull();
    expect(parseConfig({ ...base, MINIAPP_URL: " https://tests.example.com/ " }).miniAppUrl).toBe(
      "https://tests.example.com/",
    );
    expect(() => parseConfig({ ...base, MINIAPP_URL: "http://insecure.example.com" })).toThrow(
      /MINIAPP_URL/,
    );
  });

  it("throws on missing token", () => {
    expect(() => parseConfig({ ...base, BOT_TOKEN: "" })).toThrow(/BOT_TOKEN/);
  });

  it("throws on non-numeric admin id", () => {
    expect(() => parseConfig({ ...base, ADMIN_IDS: "abc" })).toThrow(/ADMIN_IDS/);
  });
});
