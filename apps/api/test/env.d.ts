import type { D1Migration } from "@cloudflare/vitest-plugin";
import type { Env as WorkerEnv } from "../src/env";

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      TEST_MIGRATIONS: D1Migration[];
      /** JSON: [{ sql, params }] from scripts/seed-sql.mjs. */
      TEST_SEED: string;
      /** apps/miniapp/public/data/index.json */
      TEST_CATALOG: string;
      /** apps/miniapp/public/data/anatomy/topic1.json */
      TEST_TOPIC: string;
    }
  }
}
