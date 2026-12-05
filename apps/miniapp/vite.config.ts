import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { parseApiUrl } from "./src/lib/source";

export default defineConfig(({ mode }) => {
  // Fail the build on a wrong content API address instead of shipping an app without questions.
  parseApiUrl(loadEnv(mode, import.meta.dirname, "VITE_").VITE_CONTENT_API);
  return {
    // Relative base: the same build works on Cloudflare Pages, GitHub Pages or any sub-path.
    base: "./",
    plugins: [react()],
    test: { environment: "node" },
  };
});
