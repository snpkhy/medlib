import { normalizeEmail } from "@medlib/shared";

/** Raw bindings as provided by the Workers runtime. */
export interface Env {
  DB: D1Database;
  /** Images of lessons; absent where image storage is not set up. */
  MEDIA?: R2Bucket;
  /** Cloudflare Access team domain, e.g. https://medlib.cloudflareaccess.com; empty = no admin. */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) tag of the Access application in front of the admin. */
  ACCESS_AUD?: string;
  /**
   * Access service tokens that may use the admin, for scripts such as the MCP server
   * (apps/mcp): comma-separated `<client id>=<email>` pairs. A service token has no email of its
   * own, so it acts as that email, which still needs a role in the admin. Empty = none.
   */
  ACCESS_SERVICE_TOKENS?: string;
  /**
   * Local development only: lets the admin work without Access, as this editor. Honoured only
   * when Access is not configured and the request comes to localhost. Never set it in a deploy.
   */
  DEV_EDITOR_EMAIL?: string;
  /** Email of the owner: always an admin, so the admin can never lock everyone out. */
  OWNER_EMAIL?: string;
  /** Token of the Telegram bot whose Mini App signs in to `/v1/me/*` (a Worker secret). */
  BOT_TOKEN?: string;
  /** Comma-separated origins of the study app that may call `/v1/me/*` from a browser. */
  APP_ORIGINS?: string;
}

export interface AccessConfig {
  teamDomain: string;
  aud: string;
  /** Client ID of an allowed service token → the lower-cased email it acts as. */
  serviceTokens: ReadonlyMap<string, string>;
}

/** Validated config derived from {@link Env}. */
export interface Config {
  /** null when Access is not configured: the admin routes then refuse every request. */
  access: AccessConfig | null;
  /** Editor email for local development without Access, or null. */
  devEditor: string | null;
  /** Lower-cased owner email; required with Access, optional locally. */
  owner: string | null;
}

function parseOwner(value: string | undefined): string | null {
  if ((value ?? "").trim() === "") return null;
  const owner = normalizeEmail(value);
  if (!owner) throw new Error(`OWNER_EMAIL is not an email address: "${value}"`);
  return owner;
}

/** Client IDs look like `<32 hex>.access`; allow any id without separators or spaces. */
const CLIENT_ID = /^[A-Za-z0-9._-]{1,128}$/;

function parseServiceTokens(value: string | undefined): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const part of (value ?? "").split(",")) {
    if (part.trim() === "") continue;
    const [rawId = "", rawEmail = "", ...rest] = part.split("=");
    const id = rawId.trim();
    const email = normalizeEmail(rawEmail);
    if (rest.length > 0 || !CLIENT_ID.test(id) || !email) {
      throw new Error(`ACCESS_SERVICE_TOKENS must list <client id>=<email> pairs, got "${part}"`);
    }
    if (tokens.has(id)) throw new Error(`ACCESS_SERVICE_TOKENS lists "${id}" twice`);
    tokens.set(id, email);
  }
  return tokens;
}

export function parseConfig(env: Env): Config {
  const owner = parseOwner(env.OWNER_EMAIL);
  const teamDomain = (env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/\/+$/, "");
  const aud = (env.ACCESS_AUD ?? "").trim();
  const devEditor = (env.DEV_EDITOR_EMAIL ?? "").trim();
  const serviceTokens = parseServiceTokens(env.ACCESS_SERVICE_TOKENS);
  if (teamDomain === "" && aud === "") {
    if (serviceTokens.size > 0) throw new Error("ACCESS_SERVICE_TOKENS needs Access to be set");
    if (devEditor === "") return { access: null, devEditor: null, owner };
    const email = normalizeEmail(devEditor);
    if (!email) throw new Error(`DEV_EDITOR_EMAIL is not an email address: "${devEditor}"`);
    return { access: null, devEditor: email, owner };
  }
  if (devEditor !== "") {
    throw new Error("DEV_EDITOR_EMAIL is for local development and cannot be used with Access");
  }
  if (teamDomain === "" || aud === "") {
    throw new Error("ACCESS_TEAM_DOMAIN and ACCESS_AUD must be set together");
  }
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(teamDomain)) {
    throw new Error(`ACCESS_TEAM_DOMAIN must be an https:// origin, got "${teamDomain}"`);
  }
  if (!owner) throw new Error("OWNER_EMAIL must be set together with Access");
  return { access: { teamDomain, aud, serviceTokens }, devEditor: null, owner };
}

/** Settings of the `/v1/me/*` routes, used by the study app inside Telegram. */
export interface MeConfig {
  /** null when the bot token is not set: the routes then refuse every request. */
  botToken: string | null;
  /** Origins that get CORS headers; empty = none. */
  origins: string[];
}

function parseOrigin(value: string): string {
  const origin = value.trim().replace(/\/+$/, "").toLowerCase();
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!local && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) {
    throw new Error(`APP_ORIGINS must list https:// origins (or http://localhost), got "${value}"`);
  }
  return origin;
}

export function parseMeConfig(env: Env): MeConfig {
  const botToken = (env.BOT_TOKEN ?? "").trim();
  const origins = (env.APP_ORIGINS ?? "")
    .split(",")
    .filter((part) => part.trim() !== "")
    .map(parseOrigin);
  return { botToken: botToken === "" ? null : botToken, origins };
}
