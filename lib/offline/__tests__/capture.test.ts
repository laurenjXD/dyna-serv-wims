import { describe, expect, it, vi } from "vitest";

const { enqueueOfflineEntry } = vi.hoisted(() => ({
  enqueueOfflineEntry: vi.fn(async () => undefined),
}));

vi.mock("../storage", () => ({ enqueueOfflineEntry }));

import { queueOfflineObservation } from "../capture";

describe("offline capture", () => {
  it("creates a versioned user-owned inspection evidence envelope and persists it", async () => {
    const entry = await queueOfflineObservation({
      capturedByUserId: "11111111-1111-4111-8111-111111111111",
      actionType: "inspection_observation",
      payload: {
        inspectionCaseId: "22222222-2222-4222-8222-222222222222",
        evidenceType: "note",
        payload: "seal is intact",
      },
    });

    expect(entry.actionType).toBe("inspection_observation");
    expect(entry.capturedByUserId).toBe("11111111-1111-4111-8111-111111111111");
    expect(entry.status).toBe("pending");
    expect(entry.payload.idempotencyKey).toContain("inspection_observation:");
    expect(enqueueOfflineEntry).toHaveBeenCalledWith(entry, "22222222-2222-4222-8222-222222222222");
  });

  it("fails closed for an unapproved operation", async () => {
    await expect(queueOfflineObservation({
      capturedByUserId: "user-1",
      actionType: "dispatch_finalization" as never,
      payload: { pickListId: "pick-1" },
    })).rejects.toThrow("offline_not_supported");
  });
});
