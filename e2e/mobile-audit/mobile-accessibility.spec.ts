import { test, expect, type Browser, type Page } from "@playwright/test";

async function openViewport(browser: Browser, width: number, height: number) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: width < 640, isMobile: width < 640,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.goto("/");
  return { context, page };
}

async function contrastOf(page: Page, selector: string) {
  return page.locator(selector).evaluate((element) => {
    const style = getComputedStyle(element);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    function rgb(color: string) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
    }
    function luminance(channels: number[]) {
      const linear = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    const a = luminance(rgb(style.color)), b = luminance(rgb(style.backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

for (const [width, height] of [[375, 667], [430, 932], [768, 1024], [1280, 800]]) {
  test(`floor components reflow and recover at ${width}px`, async ({ browser }) => {
    const { context, page } = await openViewport(browser, width, height);
    try {
      await expect(page.getByRole("heading", { name: "Warehouse work" })).toBeVisible();
      for (const flow of ["Receiving", "Picking", "Dispatch", "Inspection"]) {
        await page.getByRole("button", { name: flow, exact: true }).click();
        const input = page.getByRole("textbox", { name: "Scan or type a code" });
        await expect(input).toBeFocused();
        await input.fill("WRONG");
        await input.press("Enter");
        await expect(page.getByRole("dialog", { name: /incorrect item \/ lot scanned/i })).toBeVisible();
        await page.getByRole("button", { name: "Back to scanning" }).click();
        await input.fill("PALLET-001");
        await input.press("Enter");
        await expect(page.getByText("Pallet PALLET-001 confirmed.")).toBeVisible();
        const action = page.getByRole("button", { name: "Review confirmation" });
        await expect(action).toBeEnabled();
        const box = await action.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(64);
        expect(await contrastOf(page, '[data-testid="floor-primary-action"]')).toBeGreaterThanOrEqual(7);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        if (process.env.MOBILE_AUDIT_CAPTURE === "1" && width <= 430 && flow === "Receiving") {
          await page.screenshot({ path: `docs/mobile-audit-evidence/receiving-${width}.png`, fullPage: true });
        }
        await action.click();
        const dialog = page.getByRole("dialog", { name: "Review confirmation" });
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(action).toBeFocused();
        await page.getByRole("button", { name: "Exit", exact: true }).click();
      }
      await page.getByRole("button", { name: "Inventory", exact: true }).click();
      await expect(page.getByRole("article")).toContainText("ITEM-001");
      await page.getByRole("button", { name: "Review item" }).click();
      await expect(page.getByRole("dialog", { name: "Review confirmation" })).toBeVisible();
    } finally { await context.close(); }
  });
}

test("keyboard selection, offline queue and reconnect remain distinct", async ({ browser }) => {
  const { context, page } = await openViewport(browser, 375, 667);
  try {
    await page.getByRole("button", { name: "Receiving", exact: true }).click();
    const location = page.getByRole("combobox", { name: "Location" });
    await location.focus();
    await location.press("ArrowDown");
    await location.press("Enter");
    await expect(location).toHaveValue("A-01");
    await context.setOffline(true);
    await expect(page.getByText(/Offline. Scans can be queued/)).toBeVisible();
    const scan = page.getByRole("textbox", { name: "Scan or type a code" });
    await scan.fill("PALLET-001"); await scan.press("Enter");
    await expect(page.getByText(/Scan saved locally/)).toBeVisible();
    await expect(page.getByText("Pallet PALLET-001 confirmed.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Review confirmation" })).toBeDisabled();
    await context.setOffline(false);
    await scan.fill("PALLET-001"); await scan.press("Enter");
    await expect(page.getByText("Pallet PALLET-001 confirmed.")).toBeVisible();
  } finally { await context.close(); }
});

test("dark theme, reduced motion and modal keyboard containment", async ({ browser }) => {
  const { context, page } = await openViewport(browser, 430, 932);
  try {
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Receiving", exact: true }).click();
    await expect(page.getByRole("button", { name: "Review confirmation" })).toBeDisabled();
    expect(await contrastOf(page, '[data-testid="floor-primary-action"]')).toBeGreaterThanOrEqual(4.5);
    await page.getByRole("button", { name: "Exit" }).click();
    await page.getByRole("button", { name: "Load sample" }).click();
    const pulse = page.locator('[class*="motion-safe:animate-pulse"]').first();
    await expect(pulse).toBeAttached();
    expect(await pulse.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
    await page.getByRole("button", { name: "Inventory", exact: true }).click();
    await page.getByRole("button", { name: "Review item" }).click();
    const dialog = page.getByRole("dialog", { name: "Review confirmation" });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  } finally { await context.close(); }
});
