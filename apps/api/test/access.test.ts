import { describe, expect, it } from "vitest";
import { verifyAccessToken } from "../src/access";
import { AUD, makeKey, NOW, sign, TEAM, validClaims } from "./helpers";

const config = { teamDomain: TEAM, aud: AUD };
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
});
