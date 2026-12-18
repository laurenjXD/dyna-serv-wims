import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ resolver: vi.fn(), session: vi.fn(), replay: vi.fn(), record: vi.fn() }));
vi.mock("@/lib/auth/page-resolver", () => ({ createPageResolver: mocks.resolver }));
vi.mock("@/lib/auth/get-authenticated-session", () => ({ getAuthenticatedSession: mocks.session }));
vi.mock("@/lib/db/rls-pool", () => ({ rlsPool: {} }));
vi.mock("@/lib/actions/inspection-evidence", () => ({ recordInspectionEvidence: mocks.record }));
vi.mock("@/lib/offline/server-replay", () => ({
  ReplayCommandRejected: class ReplayCommandRejected extends Error { constructor(public result: unknown) { super("offline_scan_rejected"); } },
  scanCommandFingerprint: vi.fn(() => "a".repeat(64)),
  replayScan: mocks.replay,
}));

import { POST } from "./route";
import { ReplayCommandRejected } from "@/lib/offline/server-replay";

const body = { outbox_id: "op-1", action_type: "receiving_scan_observation", captured_by_user_id: "user-1",
  payload: { wrrId: "wrr-1", wrrItemId: "line-1", scannedBarcode: "BC-1" } };
function request(data: unknown = body) {
  return new Request("http://localhost/api/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
}

describe("POST /api/sync pallet-only boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolver.mockResolvedValue({});
    mocks.session.mockResolvedValue({ userId: "11111111-1111-4111-8111-111111111111" });
    mocks.record.mockResolvedValue({ ok: true, evidenceId: "evidence-id" });
  });
  it.each([null, [], false])("rejects a non-object envelope: %j", async (data) => {
    const result = await POST(request(data));
    expect(result.status).toBe(400);
  });

  it("rejects inherited object keys as unregistered policies", async () => {
    const result = await POST(request({ ...body, action_type: "__proto__" }));
    expect(result.status).toBe(422);
    expect(await result.json()).toMatchObject({ outcome: "rejected", detail: { reason: "offline_not_supported" } });
  });

  it.each([
    ["receiving_scan_observation", { wrrId: "wrr-1", wrrItemId: "line-1", scannedBarcode: "BC-1" }],
    ["pick_list_scan_observation", { pickListId: "pick-1", pickListItemId: "line-1", scannedBarcode: "PAL-1" }],
  ])("rejects retired physical scan replay: %s", async (actionType, payload) => {
    const result = await POST(request({ ...body, action_type: actionType, payload }));
    expect(result.status).toBe(422);
    expect(await result.json()).toMatchObject({ outcome: "rejected", detail: { reason: "offline_scan_workflow_retired" } });
  });

  it("replays evidence through the idempotent server transaction", async () => {
    mocks.replay.mockImplementation(async (_deps, _command, apply) => ({ outcome: "applied", detail: await apply({}) }));
    const actor = "11111111-1111-4111-8111-111111111111";
    const caseId = "22222222-2222-4222-8222-222222222222";
    const operationId = "33333333-3333-4333-8333-333333333333";
    const result = await POST(request({ outbox_id: operationId, captured_by_user_id: actor,
      action_type: "inspection_observation", version: 1,
      payload: { inspectionCaseId: caseId, evidenceType: "note", payload: "seal is intact",
        capturedAt: "2026-12-18T16:00:00.000Z", clientSequenceId: 1 } }));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ outcome: "applied", detail: { ok: true, evidenceId: "evidence-id" } });
    expect(mocks.record).toHaveBeenCalledWith({}, { operationId, inspectionCaseId: caseId,
      evidenceType: "note", payload: "seal is intact", clientCapturedAt: "2026-12-18T16:00:00.000Z", clientSequenceId: 1 }, {});
  });

  it("keeps closed cases as conflicts and never reports evidence saved", async () => {
    mocks.replay.mockImplementation(async (_deps, _command, apply) => {
      try { return { outcome: "applied", detail: await apply({}) }; }
      catch (error) { throw error; }
    });
    mocks.record.mockResolvedValue({ ok: false, reason: "inspection_case_not_open" });
    mocks.replay.mockImplementationOnce(async (_deps, _command, apply) => {
      const result = await apply({});
      if (!result.ok) throw new ReplayCommandRejected(result);
      return { outcome: "applied", detail: result };
    });
    const result = await POST(request({ outbox_id: "33333333-3333-4333-8333-333333333333",
      captured_by_user_id: "11111111-1111-4111-8111-111111111111", action_type: "inspection_observation", version: 1,
      payload: { inspectionCaseId: "22222222-2222-4222-8222-222222222222", evidenceType: "note", payload: "note",
        capturedAt: "2026-12-18T16:00:00.000Z", clientSequenceId: 1 } }));
    expect(result.status).toBe(422);
    expect(await result.json()).toMatchObject({ outcome: "conflict", detail: { reason: "inspection_case_not_open" } });
  });
});
