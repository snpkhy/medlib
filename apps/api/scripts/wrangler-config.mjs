/**
 * Writes wrangler.<env>.json for a deploy or a remote migration, so that database IDs and
 * Access settings come from environment variables instead of git.
 *
 * Usage: node scripts/wrangler-config.mjs <dev|production> [--assets]
 *
 * --assets adds the admin build (apps/admin/dist) as static assets; deploys pass it, migrations
 * do not need it.
 *
 * Values are read from the environment (CI), then from .env.<env> next to package.json
 * (local; see .env.example). A real environment variable wins over the file.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const ENVIRONMENTS = {
  dev: { name: "medlib-api-dev", database: "medlib-content-dev", media: "medlib-media-dev" },
  production: { name: "medlib-api", database: "medlib-content-prod", media: "medlib-media-prod" },
};
const REQUIRED = ["CONTENT_DB_ID", "ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "OWNER_EMAIL"];

const root = path.join(import.meta.dirname, "..");
const envName = process.argv[2];
const withAssets = process.argv.includes("--assets");
const target = ENVIRONMENTS[envName];
if (!target) {
  console.error(
    `Usage: node scripts/wrangler-config.mjs <${Object.keys(ENVIRONMENTS).join("|")}> [--assets]`,
  );
  process.exit(1);
}

const file = path.join(root, `.env.${envName}`);
const fromFile = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
const value = (key) => (process.env[key] ?? fromFile[key] ?? "").trim();

const missing = REQUIRED.filter((key) => value(key) === "");
if (missing.length > 0) {
  console.error(
    `Missing ${missing.join(", ")} for "${envName}": set them in the environment or in .env.${envName}`,
  );
  process.exit(1);
}

const config = {
  name: target.name,
  main: "src/index.ts",
  compatibility_date: "2026-11-01",
  compatibility_flags: ["nodejs_compat"],
  // Workers Logs keeps what the Worker writes with console.*, including every log entry as JSON.
  observability: { enabled: true },
  // The admin app (apps/admin, built into dist/admin) is served at /admin/ from this Worker, so
  // that one Access application covers the admin page and the /v1/admin API on the same host.
  ...(withAssets ? { assets: { directory: "../admin/dist" } } : {}),
  vars: {
    ACCESS_TEAM_DOMAIN: value("ACCESS_TEAM_DOMAIN"),
    ACCESS_AUD: value("ACCESS_AUD"),
    OWNER_EMAIL: value("OWNER_EMAIL"),
    // Optional: without it the study app cannot call /v1/me/* from a browser.
    APP_ORIGINS: value("APP_ORIGINS"),
    // Optional: Access service tokens allowed in the admin, e.g. for the MCP server (apps/mcp).
    ACCESS_SERVICE_TOKENS: value("ACCESS_SERVICE_TOKENS"),
  },
  d1_databases: [
    {
      binding: "DB",
      database_name: target.database,
      database_id: value("CONTENT_DB_ID"),
      migrations_dir: "migrations",
    },
  ],
  // Images of lessons. Create the bucket once: `wrangler r2 bucket create <name>`.
  r2_buckets: [{ binding: "MEDIA", bucket_name: target.media }],
};
const out = path.join(root, `wrangler.${envName}.json`);
writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Wrote ${path.relative(process.cwd(), out)}`);
