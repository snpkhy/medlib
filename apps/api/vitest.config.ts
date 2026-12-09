import { readFileSync } from "node:fs";
import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
// @ts-expect-error: a plain .mjs script without type declarations
import { defaultDataDir, seedStatements } from "./scripts/seed-sql.mjs";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
      return {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            ACCESS_TEAM_DOMAIN: "https://medlib-test.cloudflareaccess.com",
            ACCESS_AUD: "test-aud",
            // A developer's .dev.vars may set it; tests run as if behind Access.
            DEV_EDITOR_EMAIL: "",
            // The signer of validClaims() is the owner, so most tests act as an admin.
            OWNER_EMAIL: "editor@example.com",
            // A fake token: tests sign Telegram init data with it (test/helpers.ts).
            BOT_TOKEN: "123456:test-bot-token",
            APP_ORIGINS: "https://app.test",
            TEST_MIGRATIONS: migrations,
            // The real shipped data, to prove the seed + API return exactly the app's files.
            TEST_SEED: JSON.stringify(seedStatements()),
            TEST_CATALOG: readFileSync(path.join(defaultDataDir, "index.json"), "utf8"),
            TEST_TOPIC: readFileSync(path.join(defaultDataDir, "anatomy", "topic1.json"), "utf8"),
          },
        },
      };
    }),
  ],
  test: {
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
