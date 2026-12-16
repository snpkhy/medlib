import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import type { Env } from "./src/env";

/**
 * Every variable the bot reads. Miniflare bindings override a developer's `.dev.vars`, and the type
 * makes a new variable in `Env` fail typecheck until it gets a test value here.
 */
const testVars: Required<Omit<Env, "DB">> = {
  BOT_TOKEN: "123456:TEST",
  WEBHOOK_SECRET: "test-secret",
  CHANNEL_ID: "-1000000000000",
  ADMIN_IDS: "",
  PROTECT_CONTENT: "false",
  MEMBERSHIP_TTL_SECONDS: "3600",
  MINIAPP_URL: "",
  CHANNEL_INVITE_URL: "",
};

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
      return {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: { ...testVars, TEST_MIGRATIONS: migrations },
        },
      };
    }),
  ],
  test: {
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
