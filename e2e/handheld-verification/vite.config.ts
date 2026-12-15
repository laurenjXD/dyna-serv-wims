import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: resolve(process.cwd(), "e2e/handheld-verification"),
  resolve: { alias: { "@": resolve(process.cwd()) } },
});
