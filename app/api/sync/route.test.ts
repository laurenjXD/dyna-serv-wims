import { describe, expect, it } from "vitest";

import { POST } from "./route";

const body = { outbox_id: "op-1", action_type: "receiving_scan_observation", captured_by_user_id: "user-1",
  payload: { wrrId: "wrr-1", wrrItemId: "line-1", scannedBarcode: "BC-1" } };
function request(data: unknown = body) {
  return new Request("http://localhost/api/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
}

describe("POST /api/sync pallet-only boundary", () => {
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

  it("rejects inspection evidence until an offline replay contract is configured", async () => {
    const result = await POST(request({ ...body, action_type: "inspection_observation", payload: { inspectionCaseId: "case-1" } }));
    expect(result.status).toBe(422);
    expect(await result.json()).toMatchObject({ outcome: "rejected", detail: { reason: "inspection_sync_not_configured" } });
  });
});
