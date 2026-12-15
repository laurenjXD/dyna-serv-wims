import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // These suites use their own isolated servers and configurations.
  testIgnore: ["**/mobile-audit/**", "**/handheld-verification/**", "**/authenticated-mobile/**"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",

  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    // Floor surface: simulate a mobile/handheld scanner device
    {
      name: "floor-mobile",
      use: {
        ...devices["Pixel 7"],
        // Scanner input simulated as keyboard Enter-terminated events
        // per specs/00-steering/testing.md floor/hardware strategy
      },
    },
  ],

  // Start the Next.js dev server before tests (CI: expect it already running)
  webServer: process.env.CI
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
