/** Admin users and their roles in D1. */
import type { AdminUser, Role } from "@medlib/shared";

interface UserRow {
  email: string;
  role: Role;
  added_by: string;
  added_at: string;
}

/** The role of a signed-in email: the owner is always admin, others need a row. */
export async function roleOf(
  db: D1Database,
  owner: string | null,
  email: string,
): Promise<Role | null> {
  if (owner !== null && email === owner) return "admin";
  const row = await db
    .prepare("SELECT role FROM users WHERE email = ?")
    .bind(email)
    .first<{ role: Role }>();
  return row?.role ?? null;
}

export async function listUsers(db: D1Database): Promise<AdminUser[]> {
  const { results } = await db
    .prepare("SELECT email, role, added_by, added_at FROM users ORDER BY email")
    .all<UserRow>();
  return results.map((r) => ({
    email: r.email,
    role: r.role,
    addedBy: r.added_by,
    addedAt: r.added_at,
  }));
}

/** Adds a user or changes their role. */
export async function putUser(
  db: D1Database,
  email: string,
  role: Role,
  by: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (email, role, added_by) VALUES (?1, ?2, ?3)
       ON CONFLICT (email) DO UPDATE SET role = excluded.role, updated_at = datetime('now')`,
    )
    .bind(email, role, by)
    .run();
}

/** Removes a user and revokes their API keys, so adding them back does not revive an old key. */
export async function deleteUser(db: D1Database, email: string): Promise<boolean> {
  const [result] = await db.batch([
    db.prepare("DELETE FROM users WHERE email = ?").bind(email),
    db
      .prepare(
        `UPDATE api_keys SET revoked_at = datetime('now')
         WHERE owner_email = ? AND revoked_at IS NULL`,
      )
      .bind(email),
  ]);
  return (result?.meta.changes ?? 0) > 0;
}
