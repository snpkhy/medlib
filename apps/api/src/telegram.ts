/**
 * Telegram Mini App sign-in: checks the `initData` string Telegram hands the app, as described in
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */

/** Init data older than this, in seconds, is refused: 24 hours (spec decision of 2026-12-10). */
export const INIT_DATA_MAX_AGE = 24 * 60 * 60;

/** How far `auth_date` may lie in the future, in seconds, to allow for clock skew. */
const CLOCK_SKEW = 60;

/** Real init data is well under 1 KB; anything this long is not from Telegram. */
const MAX_INIT_DATA_LENGTH = 4096;

/** The Telegram user behind a request. */
export interface TelegramUser {
  id: number;
}

const encoder = new TextEncoder();

async function hmacKey(secret: BufferSource): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function parseUser(value: string | null): TelegramUser | null {
  if (value === null) return null;
  let user: unknown;
  try {
    user = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof user !== "object" || user === null) return null;
  const { id } = user as { id?: unknown };
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? { id } : null;
}

/**
 * The user named by `initData` when Telegram signed it with `botToken` and it is at most
 * {@link INIT_DATA_MAX_AGE} seconds old at `now` (seconds since the epoch); otherwise null.
 *
 * The signature is HMAC-SHA256 of the other fields, sorted by name as `key=value` lines, under
 * the key HMAC-SHA256("WebAppData", botToken). `crypto.subtle.verify` compares in constant time.
 */
export async function verifyInitData(
  initData: string,
  botToken: string,
  now: number,
): Promise<TelegramUser | null> {
  if (initData === "" || initData.length > MAX_INIT_DATA_LENGTH) return null;
  const fields = new Map<string, string>();
  for (const [name, value] of new URLSearchParams(initData)) {
    // A repeated field could be read one way here and another way by the signer.
    if (fields.has(name)) return null;
    fields.set(name, value);
  }
  const hash = hexToBytes(fields.get("hash") ?? "");
  if (!hash) return null;
  fields.delete("hash");

  const check = [...fields.keys()]
    .sort()
    .map((name) => `${name}=${fields.get(name)}`)
    .join("\n");
  const secret = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(encoder.encode("WebAppData")),
    encoder.encode(botToken),
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    hash,
    encoder.encode(check),
  );
  if (!valid) return null;

  const authDate = Number(fields.get("auth_date"));
  if (!Number.isSafeInteger(authDate)) return null;
  if (now - authDate > INIT_DATA_MAX_AGE || authDate - now > CLOCK_SKEW) return null;
  return parseUser(fields.get("user") ?? null);
}
