/** Raw bindings as provided by the Workers runtime. */
export interface Env {
  DB: D1Database;
  /** Cloudflare Access team domain, e.g. https://medlib.cloudflareaccess.com; empty = no admin. */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) tag of the Access application in front of the admin. */
  ACCESS_AUD?: string;
  /**
   * Local development only: lets the admin work without Access, as this editor. Honoured only
   * when Access is not configured and the request comes to localhost. Never set it in a deploy.
   */
  DEV_EDITOR_EMAIL?: string;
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
}

export function parseConfig(env: Env): Config {
  const teamDomain = (env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/\/+$/, "");
  const aud = (env.ACCESS_AUD ?? "").trim();
  const devEditor = (env.DEV_EDITOR_EMAIL ?? "").trim();
  if (teamDomain === "" && aud === "") {
    return { access: null, devEditor: devEditor === "" ? null : devEditor };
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
  return { access: { teamDomain, aud }, devEditor: null };
}
