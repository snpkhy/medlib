import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, makeKey, sign, validClaims } from "./helpers";

const key = await makeKey("k1");
const ownerToken = await sign(key, validClaims());
const tokenFor = (email: string) => sign(key, validClaims({ email }));

async function addUser(email: string, role: string): Promise<void> {
  await env.DB.prepare("INSERT INTO users (email, role, added_by) VALUES (?, ?, 'test')")
    .bind(email, role)
    .run();
}

const putUser = (token: string, email: string, body: unknown) =>
  call(key, `/v1/admin/users/${encodeURIComponent(email)}`, {
    method: "PUT",
    token,
    body: JSON.stringify(body),
  });

describe("roles", () => {
  it("refuses a signed-in account that is not a user and names it", async () => {
    const res = await call(key, "/v1/admin/me", { token: await tokenFor("Stranger@Example.com") });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "not a user of the admin",
      email: "Stranger@Example.com",
    });
  });

  it("matches emails without regard to case", async () => {
    await addUser("mixed@example.com", "viewer");
    const res = await call(key, "/v1/admin/me", { token: await tokenFor("Mixed@Example.COM") });
    expect(await res.json()).toEqual({ email: "mixed@example.com", role: "viewer", owner: false });
  });

  it("lets a viewer look but not change content", async () => {
    await addUser("viewer@example.com", "viewer");
    const token = await tokenFor("viewer@example.com");
    const body = JSON.stringify({ name: { uk: "Х" } });
    const res = await call(key, "/v1/admin/subjects/v1", { method: "PUT", token, body });
    expect(res.status).toBe(403);
    expect(await env.DB.prepare("SELECT 1 FROM subjects WHERE id = 'v1'").first()).toBeNull();
  });

  it("lets an editor change content but not users", async () => {
    await addUser("ed@example.com", "editor");
    const token = await tokenFor("ed@example.com");
    const body = JSON.stringify({ name: { uk: "Предмет" } });
    expect((await call(key, "/v1/admin/subjects/e1", { method: "PUT", token, body })).status).toBe(
      200,
    );
    expect((await call(key, "/v1/admin/users", { token })).status).toBe(403);
    expect((await putUser(token, "x@example.com", { role: "editor" })).status).toBe(403);
  });
});

describe("managing users", () => {
  it("adds, changes, lists and removes a user", async () => {
    expect((await putUser(ownerToken, "New.Person@Example.com", { role: "editor" })).status).toBe(
      200,
    );
    expect((await putUser(ownerToken, "new.person@example.com", { role: "viewer" })).status).toBe(
      200,
    );

    const list = await call(key, "/v1/admin/users", { token: ownerToken });
    expect(list.headers.get("cache-control")).toBe("no-store");
    const body = (await list.json()) as {
      owner: string;
      users: { email: string; role: string; addedBy: string }[];
    };
    expect(body.owner).toBe("editor@example.com");
    expect(body.users.find((u) => u.email === "new.person@example.com")).toMatchObject({
      role: "viewer",
      addedBy: "editor@example.com",
    });

    const del = (email: string) =>
      call(key, `/v1/admin/users/${email}`, { method: "DELETE", token: ownerToken });
    expect((await del("new.person@example.com")).status).toBe(200);
    expect((await del("new.person@example.com")).status).toBe(404);
  });

  it("protects the owner and the caller's own role", async () => {
    expect((await putUser(ownerToken, "editor@example.com", { role: "viewer" })).status).toBe(400);
    await addUser("admin2@example.com", "admin");
    const admin2 = await tokenFor("admin2@example.com");
    expect((await putUser(admin2, "admin2@example.com", { role: "viewer" })).status).toBe(400);
    const res = await call(key, "/v1/admin/users/admin2@example.com", {
      method: "DELETE",
      token: admin2,
    });
    expect(res.status).toBe(400);
    expect((await putUser(admin2, "third@example.com", { role: "admin" })).status).toBe(200);
  });

  it("refuses bad emails, roles and methods", async () => {
    expect((await putUser(ownerToken, "not-an-email", { role: "editor" })).status).toBe(400);
    expect((await putUser(ownerToken, "ok@example.com", { role: "boss" })).status).toBe(400);
    expect((await putUser(ownerToken, "ok@example.com", {})).status).toBe(400);
    expect((await call(key, "/v1/admin/users", { method: "PUT", token: ownerToken })).status).toBe(
      405,
    );
    expect(
      await env.DB.prepare("SELECT 1 FROM users WHERE email = 'ok@example.com'").first(),
    ).toBeNull();
  });

  it("needs a valid token like every admin route", async () => {
    expect((await call(key, "/v1/admin/users")).status).toBe(401);
  });
});
