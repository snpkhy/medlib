import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { createHmac } from "node:crypto";
import { createHandler } from "../src/handler";

export const TEAM = "https://medlib-test.cloudflareaccess.com";
export const AUD = "test-aud";
/** Fixed "now" in seconds. */
export const NOW = 1_800_000_000;

export interface SigningKey {
  jwk: JsonWebKey;
  signer: CryptoKey;
}

export async function makeKey(kid: string): Promise<SigningKey> {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
  return { jwk: { ...jwk, kid } as JsonWebKey, signer: pair.privateKey };
}

function base64Url(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sign(
  key: SigningKey,
  claims: Record<string, unknown>,
  kid = (key.jwk as JsonWebKey & { kid: string }).kid,
): Promise<string> {
  const head = base64Url(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const body = base64Url(JSON.stringify(claims));
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key.signer,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${base64Url(new Uint8Array(signature))}`;
}

export function validClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    aud: [AUD],
    iss: TEAM,
    email: "editor@example.com",
    exp: NOW + 600,
    iat: NOW - 10,
    ...overrides,
  };
}

/** Calls the Worker with test keys and a fixed clock. A full URL in `path` sets the host. */
export async function call(
  key: SigningKey,
  path: string,
  init: RequestInit & { token?: string | null } = {},
  envOverride: Partial<Cloudflare.Env> = {},
): Promise<Response> {
  const handler = createHandler({ loadKeys: async () => [key.jwk], now: () => NOW });
  const headers = new Headers(init.headers);
  if (init.token) headers.set("Cf-Access-Jwt-Assertion", init.token);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const ctx = createExecutionContext();
  const fetchHandler = handler.fetch;
  if (!fetchHandler) throw new Error("handler has no fetch");
  const res = await fetchHandler(
    new Request(path.startsWith("http") ? path : `https://api.test${path}`, {
      ...init,
      headers,
    }) as Request<unknown, IncomingRequestCfProperties>,
    { ...env, ...envOverride },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

/** The fake bot token the tests run with (vitest.config.ts); never a real one. */
export const BOT_TOKEN = "123456:test-bot-token";

/**
 * Telegram Mini App init data signed the way Telegram signs it, with node:crypto so that the
 * test does not reuse the code under test. `fields` are the raw values; `user` is a JSON string.
 */
export function signInitData(fields: Record<string, string>, botToken = BOT_TOKEN): string {
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

/** Init data of Telegram user `id`, signed `age` seconds before {@link NOW}. */
export function initDataFor(id: number, age = 60, botToken = BOT_TOKEN): string {
  return signInitData(
    {
      auth_date: String(NOW - age),
      query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
      user: JSON.stringify({ id, first_name: "Test", language_code: "uk" }),
    },
    botToken,
  );
}
