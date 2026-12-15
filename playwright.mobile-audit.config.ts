import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/mobile-audit",
  testMatch: "**/*.spec.ts",
  timeout: 45000,
  workers: 2,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/mobile-audit" }]],
  use: { baseURL: "http://127.0.0.1:4179", browserName: "chromium", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    command: "node node_modules/vite/bin/vite.js --config e2e/mobile-audit/vite.config.ts --host 127.0.0.1 --port 4179 --strictPort",
    url: "http://127.0.0.1:4179",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
