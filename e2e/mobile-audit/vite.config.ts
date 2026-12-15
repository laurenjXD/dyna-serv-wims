import { defineConfig } from "vite";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/postcss";

export default defineConfig({
  root: resolve(process.cwd(), "e2e/mobile-audit"),
  resolve: { alias: [
    { find: /^next\/link$/, replacement: resolve(process.cwd(), "e2e/mobile-audit/fixture-link.tsx") },
    { find: "@", replacement: resolve(process.cwd()) },
  ] },
  esbuild: { jsx: "automatic" },
  css: { postcss: { plugins: [tailwindcss()] } },
});
