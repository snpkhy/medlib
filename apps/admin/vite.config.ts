import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Where `pnpm dev:api` listens; the dev server sends API calls there. */
const LOCAL_API = "http://localhost:8788";

export default defineConfig({
  // The content API Worker serves this build at /admin/, on the same host as the API, so that
  // one Cloudflare Access application covers both and the browser sends its cookie to both.
  base: "/admin/",
  build: { outDir: "dist/admin", emptyOutDir: true },
  plugins: [react()],
  server: { port: 5174, proxy: { "/v1": { target: LOCAL_API, changeOrigin: true } } },
  test: { environment: "node" },
});
