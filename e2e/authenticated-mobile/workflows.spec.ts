import { test, expect, type Page } from "@playwright/test";
import { credentials, requireMobileEnvironment, type MobileRole } from "./environment";

// Never authenticate unless the isolated environment was explicitly enabled.
test.skip(process.env.MOBILE_E2E_ISOLATED !== "1", "Requires an isolated local test stack and disposable accounts.");

async function signIn(page: Page, role: MobileRole) {
  const { email, password } = credentials(role);
  const origin = requireMobileEnvironment();
  await page.goto(new URL("/login", origin).href);
  expect(new URL(page.url()).origin).toBe(origin);
  await page.locator('input[type="email"]').fill(email!);
  await page.locator('input[type="password"]').fill(password!);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
  expect(new URL(page.url()).origin).toBe(origin);
}

async function checkPage(page: Page, path: string, heading: RegExp, scanFlow = false) {
  await page.goto(new URL(path, requireMobileEnvironment()).href);
  await expect(page).toHaveURL((url) => url.pathname === path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  if (scanFlow) {
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
  }
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
}

for (const [width, height] of [[375, 667], [430, 932], [768, 1024], [1280, 800]]) {
  test.describe(`${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: width < 640, hasTouch: width < 640, contextOptions: { reducedMotion: "reduce" } });
    test.beforeEach(() => { requireMobileEnvironment(); });

    test("staff can review seeded floor workflows", async ({ page }) => {
      await signIn(page, "STAFF");
      await checkPage(page, "/receiving", /Inbound Management/i);
      await checkPage(page, "/inventory", /Master Inventory/i);
      await checkPage(page, "/outgoing", /Outgoing Dispatches/i);
      const id = (key: string) => process.env[`MOBILE_E2E_${key}`]!;
      const receive = `/receiving/${id("WRR_ID")}/receive`;
      await page.goto(new URL(receive, requireMobileEnvironment()).href);
      await expect(page.getByText("Physical pallet receiving")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
      await page.getByRole("link", { name: /Add physical pallet|Count and label another physical pallet/i }).click();
      await expect(page.getByRole("heading", { name: "Build one pallet" })).toBeVisible();
      const search = page.getByRole("combobox", { name: "Search expected WRR items" });
      await expect(search).toBeVisible();
      await search.focus();
      await expect(search).toBeFocused();
      await expect(page.getByRole("listbox", { name: "Matching expected WRR lines" })).toBeVisible();
      await search.press("ArrowDown");
      await search.press("Enter");
      await expect(page.getByLabel("Cartons on this pallet")).toBeVisible();
      // Do not submit scans or physical commitments during read-only review.
      await checkPage(page, `/pick-lists/${id("PICK_ID")}/pick`, /Review Pick List/i, true);
      await checkPage(page, `/pick-lists/${id("DISPATCH_ID")}/dispatch`, /^Dispatch$/i, true);
      await checkPage(page, `/transfers/${id("EXECUTE_TRANSFER_ID")}/execute`, /Execute Transfer/i, true);
      await checkPage(page, `/transfers/${id("INSPECT_TRANSFER_ID")}/inspect`, /Transfer Inspection/i, true);
    });

    for (const [role, path, heading] of [
      ["SUPERVISOR", "/inventory?tab=inspection", /Master Inventory/i],
      ["ADMIN", "/settings/team", /Team & roles/i],
      ["ORG", "/portal", /Welcome,/i],
    ] as const) {
      test(`${role.toLowerCase()} can review the authorized surface`, async ({ page }) => {
        await signIn(page, role);
        await page.goto(new URL(path, requireMobileEnvironment()).href);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        if (role === "SUPERVISOR") {
          await expect(page.getByRole("heading", { name: "Inspection & Movement Hub" })).toBeVisible();
        }
      });
    }
  });
}
