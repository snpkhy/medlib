import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const CLIENT_ID = "e367826f93b8d71185e03fe518aff3b4.access";
const listed = { ACCESS_SERVICE_TOKENS: `${CLIENT_ID}=mcp@example.com` };
/** Claims of a service token, as Access issues them: no email, the Client ID in common_name. */
const serviceToken = (commonName = CLIENT_ID) =>
  sign(key, validClaims({ email: undefined, type: "app", sub: "", common_name: commonName }));

describe("Access service tokens (the MCP server)", () => {
  it("acts as the mapped email with the role that email has", async () => {
    await env.DB.prepare(
      "INSERT INTO users (email, role, added_by) VALUES ('mcp@example.com', 'editor', 'test')",
    ).run();
    const token = await serviceToken();
    const me = await call(key, "/v1/admin/me", { token }, listed);
    expect(await me.json()).toEqual({ email: "mcp@example.com", role: "editor", owner: false });

    const body = JSON.stringify({ name: { uk: "Предмет" } });
    const put = await call(key, "/v1/admin/subjects/mcp1", { method: "PUT", token, body }, listed);
    expect(put.status).toBe(200);
    const row = await env.DB.prepare("SELECT updated_by FROM subjects WHERE id = 'mcp1'").first();
    expect(row).toEqual({ updated_by: "mcp@example.com" });
    // An editor, not an admin: no users, no logs.
    expect((await call(key, "/v1/admin/users", { token }, listed)).status).toBe(403);
  });

  it("refuses a service token whose email has no role", async () => {
    const noRole = { ACCESS_SERVICE_TOKENS: `${CLIENT_ID}=nobody@example.com` };
    const res = await call(key, "/v1/admin/me", { token: await serviceToken() }, noRole);
    expect(res.status).toBe(403);
  });

  it("refuses a service token that is not listed", async () => {
    const token = await serviceToken("other.access");
    expect((await call(key, "/v1/admin/me", { token }, listed)).status).toBe(401);
    expect((await call(key, "/v1/admin/me", { token: await serviceToken() })).status).toBe(401);
  });
});
