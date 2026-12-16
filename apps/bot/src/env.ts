/** Raw bindings as provided by the Workers runtime. */
export interface Env {
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  CHANNEL_ID: string;
  ADMIN_IDS: string;
  PROTECT_CONTENT: string;
  MEMBERSHIP_TTL_SECONDS: string;
  /** Public HTTPS URL of the tests Mini App; empty = no button. */
  MINIAPP_URL?: string;
  /** `https://t.me/…` invite link to the channel; empty or invalid = no join button. */
  CHANNEL_INVITE_URL?: string;
  DB: D1Database;
}

/** Validated, typed config derived from {@link Env}. */
export interface Config {
  botToken: string;
  webhookSecret: string;
  channelId: number;
  adminIds: ReadonlySet<number>;
  protectContent: boolean;
  membershipTtlSeconds: number;
  /** HTTPS URL of the Mini App, or null when not configured. */
  miniAppUrl: string | null;
  /** Invite link shown to non-members, or null when not configured. */
  channelInviteUrl: string | null;
}

function required(env: Env, key: keyof Env): string {
  const value = env[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Missing required env variable: ${key}`);
  }
  return value.trim();
}

function toInt(name: string, raw: string): number {
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) {
    throw new Error(`Env variable ${name} must be an integer, got "${raw}"`);
  }
  return n;
}

function parseMiniAppUrl(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  // Telegram only accepts HTTPS URLs for web_app buttons.
  if (!/^https:\/\/\S+$/.test(value)) {
    throw new Error(`Env variable MINIAPP_URL must be an https:// URL, got "${value}"`);
  }
  return value;
}

/** A bad link only hides the button: throwing here would fail every update. */
function parseInviteUrl(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  if (!/^https:\/\/t\.me\/\S+$/.test(value)) {
    console.error("Env variable CHANNEL_INVITE_URL is not an https://t.me/ link; no join button");
    return null;
  }
  return value;
}

export function parseConfig(env: Env): Config {
  const adminIds = (env.ADMIN_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => toInt("ADMIN_IDS", s));

  return {
    botToken: required(env, "BOT_TOKEN"),
    webhookSecret: required(env, "WEBHOOK_SECRET"),
    channelId: toInt("CHANNEL_ID", required(env, "CHANNEL_ID")),
    adminIds: new Set(adminIds),
    protectContent: (env.PROTECT_CONTENT ?? "").trim().toLowerCase() === "true",
    membershipTtlSeconds: env.MEMBERSHIP_TTL_SECONDS
      ? toInt("MEMBERSHIP_TTL_SECONDS", env.MEMBERSHIP_TTL_SECONDS.trim())
      : 3600,
    miniAppUrl: parseMiniAppUrl(env.MINIAPP_URL),
    channelInviteUrl: parseInviteUrl(env.CHANNEL_INVITE_URL),
  };
}
