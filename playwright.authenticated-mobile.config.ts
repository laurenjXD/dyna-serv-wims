import { defineConfig } from "@playwright/test";
import { requireMobileEnvironment } from "./e2e/authenticated-mobile/environment";

const baseURL = requireMobileEnvironment();

export default defineConfig({
  testDir: "./e2e/authenticated-mobile",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 120_000,
  reporter: "list",
  use: { baseURL, browserName: "chromium", trace: "off", screenshot: "off", video: "off" },
});
