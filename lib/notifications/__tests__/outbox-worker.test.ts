import { describe, expect, it, vi } from "vitest";
import { runNotificationOutboxBatch, type NotificationOutboxJob, type NotificationRoutePayload } from "../outbox-worker";

const validPayload = {
  category: "receiving_pending",
  capability: { resource: "receiving", action: "confirm" },
  sourceType: "receiving",
  sourceId: "11111111-1111-4111-8111-111111111111",
  flowType: "vmi",
  excludeUserId: "22222222-2222-4222-8222-222222222222",
  title: "Receiving work is waiting",
  body: "Open Receiving to review current work.",
};
const job = (overrides: Partial<NotificationOutboxJob> = {}): NotificationOutboxJob => ({
  id: "job-1", leaseOwner: "worker-1", payloadVersion: 1,
  payload: validPayload, attemptCount: 0, maxAttempts: 4, ...overrides,
});
function deps(overrides: Record<string, unknown> = {}) {
  return {
    claim: vi.fn(async (_limit: number): Promise<NotificationOutboxJob[]> => [job()]),
    isSourceActionable: vi.fn(async (_payload: NotificationRoutePayload) => true),
    resolveRecipients: vi.fn(async (_payload: NotificationRoutePayload) => ["user-a", "user-b"]),
    insertNotifications: vi.fn(async (_payload: NotificationRoutePayload, _recipients: string[]) => 2),
    complete: vi.fn(async (_job: NotificationOutboxJob) => {}),
    retry: vi.fn(async (_job: NotificationOutboxJob, _options: { code: string; delaySeconds: number }) => {}),
    fail: vi.fn(async (_job: NotificationOutboxJob, _options: { code: string }) => {}),
    ...overrides,
  };
}

describe("runNotificationOutboxBatch (Spec 14 amendment AC 5-7, 11)", () => {
  it("delivers to current capability recipients and completes the leased job", async () => {
    const d = deps();
    await expect(runNotificationOutboxBatch(d)).resolves.toEqual({
      claimed: 1, delivered: 1, suppressed: 0, retried: 0, failed: 0,
    });
    expect(d.resolveRecipients).toHaveBeenCalledWith(validPayload);
    expect(d.insertNotifications).toHaveBeenCalledWith(validPayload, ["user-a", "user-b"]);
    expect(d.complete).toHaveBeenCalledWith(expect.objectContaining({ id: "job-1", leaseOwner: "worker-1" }));
  });

  it("suppresses a stale source without creating notices and completes the job", async () => {
    const d = deps({ isSourceActionable: vi.fn(async () => false) });
    await expect(runNotificationOutboxBatch(d)).resolves.toEqual({
      claimed: 1, delivered: 0, suppressed: 1, retried: 0, failed: 0,
    });
    expect(d.resolveRecipients).not.toHaveBeenCalled();
    expect(d.insertNotifications).not.toHaveBeenCalled();
    expect(d.complete).toHaveBeenCalledWith(expect.objectContaining({ id: "job-1" }));
  });

  it("fails malformed or unsupported payloads without recipient lookup", async () => {
    const d = deps({ claim: vi.fn(async () => [job({ payloadVersion: 9, payload: { category: "x" } })]) });
    await expect(runNotificationOutboxBatch(d)).resolves.toEqual({
      claimed: 1, delivered: 0, suppressed: 0, retried: 0, failed: 1,
    });
    expect(d.resolveRecipients).not.toHaveBeenCalled();
    expect(d.fail).toHaveBeenCalledWith(expect.objectContaining({ id: "job-1" }), { code: "invalid_notification_payload" });
  });

  it("retries insert failures with a bounded delay and sanitized error code", async () => {
    const d = deps({ insertNotifications: vi.fn(async () => { throw new Error("secret provider token"); }) });
    await expect(runNotificationOutboxBatch(d)).resolves.toEqual({
      claimed: 1, delivered: 0, suppressed: 0, retried: 1, failed: 0,
    });
    expect(d.retry).toHaveBeenCalledWith(expect.objectContaining({ id: "job-1" }), {
      code: "notification_delivery_failed", delaySeconds: expect.any(Number),
    });
    const opts = d.retry.mock.calls[0]?.[1] as { code: string; delaySeconds: number };
    expect(opts.delaySeconds).toBeGreaterThan(0);
    expect(opts.delaySeconds).toBeLessThanOrEqual(3600);
    expect(JSON.stringify(opts)).not.toContain("secret provider token");
  });

  it("marks an exhausted retryable job failed instead of retrying again", async () => {
    const d = deps({
      claim: vi.fn(async () => [job({ attemptCount: 4, maxAttempts: 4 })]),
      insertNotifications: vi.fn(async () => { throw new Error("temporary"); }),
    });
    await expect(runNotificationOutboxBatch(d)).resolves.toEqual({
      claimed: 1, delivered: 0, suppressed: 0, retried: 0, failed: 1,
    });
    expect(d.retry).not.toHaveBeenCalled();
    expect(d.fail).toHaveBeenCalledWith(expect.objectContaining({ id: "job-1" }), { code: "notification_delivery_failed" });
  });
});
