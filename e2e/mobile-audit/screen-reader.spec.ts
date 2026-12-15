import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";

// Automated accessibility checks complement, and cannot replace, a real
// TalkBack/VoiceOver session. This fixture never accesses production data.
async function checkAccessibility(page: Page, state: string) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => {
    const engine = (window as unknown as { axe: typeof axe }).axe;
    const result = await engine.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return result.violations.map(({ id, impact, nodes }) => ({
      id, impact, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }));
  });
  expect(violations, `Automated accessibility findings in ${state}`).toEqual([]);
}

test("exposes scan status, location options and dialog focus to assistive technology", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Accessibility.enable");
    await page.goto("/");
    await page.getByRole("button", { name: "Receiving", exact: true }).click();
    const scan = page.getByRole("textbox", { name: "Scan or type a code" });
    await expect(scan).toBeFocused();
    await expect(page.getByRole("progressbar", { name: /0 of 1 pallet/ })).toHaveAttribute("aria-valuenow", "0");
    const location = page.getByRole("combobox", { name: "Location" });
    await location.focus();
    await expect(location).toHaveAttribute("aria-expanded", "true");
    await location.press("ArrowDown");
    await expect(location).toHaveAttribute("aria-activedescendant", "location-option-0");
    await expect(page.getByRole("option", { name: /A-02/ })).toHaveAttribute("aria-disabled", "true");
    await location.press("Enter");
    await expect(location).toHaveValue("A-01");
    await scan.fill("PALLET-001");
    await scan.press("Enter");
    await expect(page.getByTestId("scan-flow-result")).toHaveAttribute("role", "status");
    await expect(page.getByTestId("scan-flow-result")).toContainText("Pallet PALLET-001 confirmed.");
    await expect(page.getByRole("progressbar", { name: /1 of 1 pallet/ })).toHaveAttribute("aria-valuenow", "1");
    const confirmedTree = await cdp.send("Accessibility.getFullAXTree");
    expect(confirmedTree.nodes.some((node: { role?: { value?: string }; properties?: { name: string; value: { value?: string } }[] }) =>
      node.role?.value === "status" && node.properties?.some((property) => property.name === "live" && property.value.value === "polite"),
    )).toBe(true);
    expect(confirmedTree.nodes.some((node: { role?: { value?: string }; name?: { value?: string } }) =>
      node.role?.value === "StaticText" && node.name?.value === "Pallet PALLET-001 confirmed.",
    )).toBe(true);
    await scan.fill("WRONG");
    await scan.press("Enter");
    const dialog = page.getByRole("dialog", { name: /incorrect item \/ lot scanned/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog.getByRole("button", { name: "Back to scanning" })).toBeFocused();
    const dialogTree = await cdp.send("Accessibility.getFullAXTree");
    expect(dialogTree.nodes.some((node: { role?: { value?: string }; name?: { value?: string } }) =>
      node.role?.value === "dialog" && /incorrect item \/ lot scanned/i.test(node.name?.value ?? ""),
    )).toBe(true);
    await page.keyboard.press("Escape");
    await expect(scan).toBeFocused();
  } finally { await context.close(); }
});

for (const width of [375, 430]) {
  for (const theme of ["light", "dark"] as const) {
    test(`automated accessibility at ${width}px in ${theme} mode`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width, height: 900 }, hasTouch: true, isMobile: true,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      try {
        await page.goto("/");
        if (theme === "dark") await page.getByRole("button", { name: "Dark theme" }).click();
        await checkAccessibility(page, "work queue");
        await page.getByRole("button", { name: "Receiving", exact: true }).click();
        await checkAccessibility(page, "scan form");
        const scan = page.getByRole("textbox", { name: "Scan or type a code" });
        await scan.fill("WRONG");
        await scan.press("Enter");
        await expect(page.getByRole("dialog", { name: /incorrect item \/ lot scanned/i })).toBeVisible();
        await checkAccessibility(page, "scan discrepancy");
        await page.getByRole("button", { name: "Back to scanning" }).click();
        await scan.fill("PALLET-001");
        await scan.press("Enter");
        await expect(page.getByText("Pallet PALLET-001 confirmed.")).toBeVisible();
        await checkAccessibility(page, "confirmed scan");
        await page.getByRole("button", { name: "Review confirmation" }).click();
        await expect(page.getByRole("dialog", { name: "Review confirmation" })).toBeVisible();
        await checkAccessibility(page, "confirmation dialog");
        await page.keyboard.press("Escape");
        await expect(page.getByRole("button", { name: "Review confirmation" })).toBeFocused();
      } finally { await context.close(); }
    });
  }
}
