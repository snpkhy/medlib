/** Personal API keys: `mlk_` and 32 random bytes in base64url. D1 holds only their hashes. */
import type { ApiKey } from "@medlib/shared";

const KEY = /^mlk_[A-Za-z0-9_-]{43}$/;

export function isKeyFormat(value: string): boolean {
  return KEY.test(value);
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Hex SHA-256 of a key, as stored in `api_keys.hash`. */
export async function hashKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface KeyRow {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

const toApiKey = (r: KeyRow): ApiKey => ({
  id: r.id,
  name: r.name,
  prefix: r.prefix,
  createdAt: r.created_at,
  lastUsedAt: r.last_used_at,
  revokedAt: r.revoked_at,
});

/** Makes a key for `owner`. The result is the only place the full key ever appears. */
export async function createKey(
  db: D1Database,
  owner: string,
  name: string,
): Promise<ApiKey & { key: string }> {
  const key = `mlk_${base64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const row = await db
    .prepare(
      `INSERT INTO api_keys (id, owner_email, name, hash, prefix) VALUES (?1, ?2, ?3, ?4, ?5)
       RETURNING id, name, prefix, created_at, last_used_at, revoked_at`,
    )
    .bind(crypto.randomUUID(), owner, name, await hashKey(key), key.slice(4, 12))
    .first<KeyRow>();
  if (!row) throw new Error("api key insert returned no row");
  return { ...toApiKey(row), key };
}

/** The keys of one person, newest first, revoked ones included. */
export async function listKeys(db: D1Database, owner: string): Promise<ApiKey[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name, prefix, created_at, last_used_at, revoked_at FROM api_keys
       WHERE owner_email = ? ORDER BY created_at DESC, id`,
    )
    .bind(owner)
    .all<KeyRow>();
  return results.map(toApiKey);
}

/** Revokes a key of `owner`; false when they have no such active key. */
export async function revokeKey(db: D1Database, owner: string, id: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE api_keys SET revoked_at = datetime('now')
       WHERE id = ?1 AND owner_email = ?2 AND revoked_at IS NULL`,
    )
    .bind(id, owner)
    .run();
  return result.meta.changes > 0;
}

/** The active key with this hash and its owner, noting the time it was used; null if none. */
export async function findActiveKey(
  db: D1Database,
  hash: string,
): Promise<{ id: string; owner: string } | null> {
  const row = await db
    .prepare(
      `UPDATE api_keys SET last_used_at = datetime('now')
       WHERE hash = ? AND revoked_at IS NULL RETURNING id, owner_email`,
    )
    .bind(hash)
    .first<{ id: string; owner_email: string }>();
  return row ? { id: row.id, owner: row.owner_email } : null;
}
