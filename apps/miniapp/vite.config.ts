import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative base: the same build works on Cloudflare Pages, GitHub Pages or any sub-path.
  base: "./",
  plugins: [react()],
  test: { environment: "node" },
});
