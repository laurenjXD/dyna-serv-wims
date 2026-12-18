import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ put: vi.fn(), remove: vi.fn(), enqueue: vi.fn() }));
vi.mock("../storage", () => ({
  putEncryptedInspectionPhoto: mocks.put,
  discardEncryptedInspectionPhoto: mocks.remove,
  enqueueOfflineEntry: mocks.enqueue,
}));
vi.mock("@/lib/storage", () => ({ storage: { session: { get: () => null, set: vi.fn() } } }));

import { queueInspectionPhotoEvidence } from "../capture";

describe("offline Inspection photo capture", () => {
  beforeEach(() => vi.clearAllMocks());

  it("encrypts and queues a bounded photo under the same stable operation ID", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "sample.jpg", { type: "image/jpeg" });
    const entry = await queueInspectionPhotoEvidence({
      capturedByUserId: "11111111-1111-4111-8111-111111111111",
      inspectionCaseId: "22222222-2222-4222-8222-222222222222", file,
    });
    expect(entry.actionType).toBe("inspection_observation");
    expect(entry.payload).toMatchObject({ evidenceType: "photo", inspectionCaseId: "22222222-2222-4222-8222-222222222222" });
    expect(entry.payload.payload).toBe(`${entry.payload.inspectionCaseId}/${entry.id}`);
    expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ id: entry.id, status: "pending", size: 3,
      ciphertext: expect.any(ArrayBuffer), key: expect.objectContaining({ type: "secret" }) }));
    expect(mocks.enqueue).toHaveBeenCalledOnce();
  });

  it("rejects files over the size limit before storing them", async () => {
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" });
    await expect(queueInspectionPhotoEvidence({ capturedByUserId: "11111111-1111-4111-8111-111111111111",
      inspectionCaseId: "22222222-2222-4222-8222-222222222222", file }))
      .rejects.toThrow("inspection_photo_size_or_type_invalid");
    expect(mocks.put).not.toHaveBeenCalled();
  });
});
