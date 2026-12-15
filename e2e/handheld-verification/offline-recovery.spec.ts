import { expect, test } from "@playwright/test";
import type {} from "./main";

test("observations survive disconnection and reload, then clear only after acknowledgement", async ({ page, context }) => {
  const submissions: Array<Record<string, unknown>> = [];
  await page.route("**/api/sync", async (route) => {
    submissions.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ json: { outcome: submissions.length === 1 ? "transient" : "duplicate" } });
  });
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.handheldAudit));
  await context.setOffline(true);
  const queued = await page.evaluate(() => window.handheldAudit.queue("staff-a", "receiving_scan_observation", {
    wrrId: "wrr-test", wrrItemId: "line-test", barcode: "carton-test",
  }));
  const offline = await page.evaluate(() => window.handheldAudit.replay("staff-a"));
  expect(offline[0].outcome).toBe("transient");
  expect(submissions).toHaveLength(0);

  await context.setOffline(false);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.handheldAudit));
  expect((await page.evaluate(() => window.handheldAudit.list()))[0].id).toBe(queued.id);
  expect((await page.evaluate(() => window.handheldAudit.replay("staff-a")))[0].outcome).toBe("transient");
  expect((await page.evaluate(() => window.handheldAudit.list()))[0].status).toBe("pending");
  expect((await page.evaluate(() => window.handheldAudit.replay("staff-a")))[0].outcome).toBe("duplicate");
  expect(await page.evaluate(() => window.handheldAudit.list())).toEqual([]);
  expect(submissions).toHaveLength(2);
  expect(submissions[0].outbox_id).toBe(queued.id);
  expect(submissions[1].outbox_id).toBe(queued.id);
});

test("replay isolates actors and quarantines conflicts for review", async ({ page }) => {
  const submissions: Array<Record<string, unknown>> = [];
  await page.route("**/api/sync", async (route) => {
    submissions.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: 409, json: { outcome: "conflict" } });
  });
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.handheldAudit));
  await page.evaluate(async () => {
    await window.handheldAudit.queue("staff-a", "pick_list_scan_observation", { pickListId: "pick-a", pickListItemId: "line-a" });
    await window.handheldAudit.queue("staff-b", "inspection_observation", { inspectionCaseId: "case-b" });
  });
  expect((await page.evaluate(() => window.handheldAudit.replay("staff-a")))[0].outcome).toBe("conflict");
  expect(submissions).toHaveLength(1);
  expect(submissions[0].captured_by_user_id).toBe("staff-a");
  const entries = await page.evaluate(() => window.handheldAudit.list());
  expect(entries.find(entry => entry.capturedByUserId === "staff-a")?.status).toBe("quarantined_conflict");
  expect(entries.find(entry => entry.capturedByUserId === "staff-b")?.status).toBe("pending");
  expect(await page.evaluate(() => window.handheldAudit.replay("staff-a"))).toEqual([]);
});
