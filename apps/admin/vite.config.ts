import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  // Where the API listens: `pnpm dev:api` on this machine, or the api container under Docker.
  const apiTarget =
    loadEnv(mode, import.meta.dirname, "ADMIN_").ADMIN_API_TARGET || "http://localhost:8788";
  return {
    // The content API Worker serves this build at /admin/, on the same host as the API, so that
    // one Cloudflare Access application covers both and the browser sends its cookie to both.
    base: "/admin/",
    build: { outDir: "dist/admin", emptyOutDir: true },
    plugins: [react()],
    server: {
      port: 5174,
      proxy: {
        "/v1": {
          target: apiTarget,
          // The API accepts the local dev sign-in only for localhost, so keep that host even
          // when the API runs in another container.
          changeOrigin: false,
          headers: { host: "localhost:8788" },
        },
      },
    },
    test: { environment: "node" },
  };
});
