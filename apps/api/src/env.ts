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
   * Local development only: lets the admin work without Access, as this editor. Honoured only
   * when Access is not configured and the request comes to localhost. Never set it in a deploy.
   */
  DEV_EDITOR_EMAIL?: string;
  /** Email of the owner: always an admin, so the admin can never lock everyone out. */
  OWNER_EMAIL?: string;
}

export interface AccessConfig {
  teamDomain: string;
  aud: string;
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

export function parseConfig(env: Env): Config {
  const owner = parseOwner(env.OWNER_EMAIL);
  const teamDomain = (env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/\/+$/, "");
  const aud = (env.ACCESS_AUD ?? "").trim();
  const devEditor = (env.DEV_EDITOR_EMAIL ?? "").trim();
  if (teamDomain === "" && aud === "") {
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
  return { access: { teamDomain, aud }, devEditor: null, owner };
}
