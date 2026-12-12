/** Settings of the MCP server, read once from the environment. */

/** Cloudflare Access service token: sent as `CF-Access-Client-Id` / `CF-Access-Client-Secret`. */
export interface ServiceToken {
  id: string;
  secret: string;
}

export interface Config {
  /** Origin of the content API, without a trailing slash, e.g. http://localhost:8788. */
  apiUrl: string;
  /** null for a local API, which needs no Access (it uses DEV_EDITOR_EMAIL). */
  token: ServiceToken | null;
}

/** `pnpm dev:api` listens here. */
export const DEFAULT_API_URL = "http://localhost:8788";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseApiUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`MEDLIB_API_URL is not a URL: "${value}"`);
  }
  const local = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (!local && url.protocol !== "https:") {
    throw new Error(`MEDLIB_API_URL must be https:// (or http://localhost), got "${value}"`);
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    throw new Error(`MEDLIB_API_URL must be an origin without a path, got "${value}"`);
  }
  return url;
}

export function parseConfig(env: Record<string, string | undefined>): Config {
  const url = parseApiUrl((env.MEDLIB_API_URL ?? "").trim() || DEFAULT_API_URL);
  const id = (env.CF_ACCESS_CLIENT_ID ?? "").trim();
  const secret = (env.CF_ACCESS_CLIENT_SECRET ?? "").trim();
  if ((id === "") !== (secret === "")) {
    throw new Error("CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET must be set together");
  }
  if (id !== "" && url.protocol !== "https:") {
    // The secret would travel in clear text, and a local API does not check it anyway.
    throw new Error("the Access service token is sent only to an https:// MEDLIB_API_URL");
  }
  return { apiUrl: url.origin, token: id === "" ? null : { id, secret } };
}
