/**
 * Checks the Cloudflare Access token that Access adds to every request it lets through.
 * The admin routes trust only a valid token: the Worker URL itself may be reachable directly.
 */
import type { AccessConfig } from "./env";

export const ACCESS_HEADER = "Cf-Access-Jwt-Assertion";

/** Public keys of the Access team, as served at `<team domain>/cdn-cgi/access/certs`. */
export type LoadKeys = (teamDomain: string) => Promise<JsonWebKey[]>;

export const fetchAccessKeys: LoadKeys = async (teamDomain) => {
  const res = await fetch(`${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access certs: HTTP ${res.status}`);
  const body = (await res.json()) as { keys?: JsonWebKey[] };
  return body.keys ?? [];
};

export interface Editor {
  email: string;
}

function base64UrlDecode(part: string): Uint8Array {
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(base64UrlDecode(part)));
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Returns the editor for a valid token, or null for a missing, malformed, expired or foreign one,
 * and for a service token that is not in ACCESS_SERVICE_TOKENS.
 * `now` is in seconds.
 */
export async function verifyAccessToken(
  token: string | null,
  config: AccessConfig,
  loadKeys: LoadKeys,
  now: number,
): Promise<Editor | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [rawHeader = "", rawPayload = "", rawSignature = ""] = parts;
  const header = decodeJson(rawHeader);
  const payload = decodeJson(rawPayload);
  if (!header || !payload || header.alg !== "RS256" || typeof header.kid !== "string") {
    return null;
  }

  const jwk = (await loadKeys(config.teamDomain)).find(
    (k) => (k as JsonWebKey & { kid?: string }).kid === header.kid,
  );
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlDecode(rawSignature),
    new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
  );
  if (!valid) return null;

  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(config.aud)) return null;
  if (payload.iss !== config.teamDomain) return null;
  if (typeof payload.exp !== "number" || payload.exp <= now) return null;
  if (typeof payload.nbf === "number" && payload.nbf > now) return null;
  if (typeof payload.email === "string" && payload.email !== "") return { email: payload.email };
  // A service token has no email and carries its Client ID in common_name. Only listed tokens
  // get in, acting as the email they are mapped to.
  if (typeof payload.common_name === "string" && payload.common_name !== "") {
    const email = config.serviceTokens.get(payload.common_name);
    return email ? { email } : null;
  }
  return null;
}
