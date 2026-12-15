import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/handheld-verification",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:4181", browserName: "chromium" },
  webServer: {
    command: "node node_modules/vite/bin/vite.js --config e2e/handheld-verification/vite.config.ts --host 127.0.0.1 --port 4181 --strictPort",
    url: "http://127.0.0.1:4181",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
