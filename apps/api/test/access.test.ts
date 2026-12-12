import { describe, expect, it } from "vitest";
import { verifyAccessToken } from "../src/access";
import { AUD, makeKey, NOW, sign, TEAM, validClaims } from "./helpers";

const SERVICE_ID = "e367826f93b8d71185e03fe518aff3b4.access";
const config = {
  teamDomain: TEAM,
  aud: AUD,
  serviceTokens: new Map([[SERVICE_ID, "mcp@example.com"]]),
};

/** A service token's claims, as Access issues them: no email, the Client ID in common_name. */
function serviceClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return validClaims({
    email: undefined,
    type: "app",
    sub: "",
    common_name: SERVICE_ID,
    ...overrides,
  });
}
const key = await makeKey("k1");
const other = await makeKey("k1");
const keys = async () => [key.jwk];

describe("verifyAccessToken", () => {
  it("accepts a token signed by the team for this application", async () => {
    const token = await sign(key, validClaims());
    expect(await verifyAccessToken(token, config, keys, NOW)).toEqual({
      email: "editor@example.com",
    });
  });

  it("accepts aud given as a single string", async () => {
    const token = await sign(key, validClaims({ aud: AUD }));
    expect(await verifyAccessToken(token, config, keys, NOW)).not.toBeNull();
  });

  it("rejects a missing or malformed token", async () => {
    expect(await verifyAccessToken(null, config, keys, NOW)).toBeNull();
    expect(await verifyAccessToken("abc", config, keys, NOW)).toBeNull();
    expect(await verifyAccessToken("a.b.c", config, keys, NOW)).toBeNull();
  });

  it("rejects a token signed by another key with the same kid", async () => {
    const token = await sign(other, validClaims());
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("rejects a token whose kid the team does not publish", async () => {
    const token = await sign(key, validClaims(), "unknown");
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("rejects another application's audience", async () => {
    const token = await sign(key, validClaims({ aud: ["someone-else"] }));
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("rejects another issuer", async () => {
    const token = await sign(key, validClaims({ iss: "https://evil.cloudflareaccess.com" }));
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("rejects an expired token and one not valid yet", async () => {
    expect(
      await verifyAccessToken(await sign(key, validClaims({ exp: NOW })), config, keys, NOW),
    ).toBeNull();
    expect(
      await verifyAccessToken(await sign(key, validClaims({ nbf: NOW + 60 })), config, keys, NOW),
    ).toBeNull();
  });

  it("rejects a token without an email", async () => {
    const token = await sign(key, validClaims({ email: undefined }));
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("accepts a listed service token as the email it is mapped to", async () => {
    const token = await sign(key, serviceClaims());
    expect(await verifyAccessToken(token, config, keys, NOW)).toEqual({ email: "mcp@example.com" });
  });

  it("rejects a service token that is not listed", async () => {
    const token = await sign(key, serviceClaims({ common_name: "other.access" }));
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });

  it("rejects a service token when none are listed", async () => {
    const token = await sign(key, serviceClaims());
    const none = { ...config, serviceTokens: new Map<string, string>() };
    expect(await verifyAccessToken(token, none, keys, NOW)).toBeNull();
  });

  it("checks a service token like any other: signature, audience, expiry", async () => {
    expect(
      await verifyAccessToken(await sign(other, serviceClaims()), config, keys, NOW),
    ).toBeNull();
    const foreign = await sign(key, serviceClaims({ aud: ["someone-else"] }));
    expect(await verifyAccessToken(foreign, config, keys, NOW)).toBeNull();
    const expired = await sign(key, serviceClaims({ exp: NOW }));
    expect(await verifyAccessToken(expired, config, keys, NOW)).toBeNull();
  });

  it("does not look up prototype keys as Client IDs", async () => {
    const token = await sign(key, serviceClaims({ common_name: "constructor" }));
    expect(await verifyAccessToken(token, config, keys, NOW)).toBeNull();
  });
});
