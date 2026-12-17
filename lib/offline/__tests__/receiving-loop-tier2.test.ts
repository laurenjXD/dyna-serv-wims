// Tier 2 guard for the receiving line loop (specs/03-offline-mode-and-client-storage,
// amendment-receiving-line-loop.md "Handheld loses connection": confirmation blocked
// until online). None of the loop actions may be admitted to the offline queue.
import { describe, expect, it } from "vitest";
import { admitOfflineOperation, isTierTwoOfflineAction } from "../index";

const LOOP_ACTIONS = [
  "getReceivingLineLoopState",
  "reconcileReceivingLine",
  "scanReceivingPallet",
  "discardReceivingPalletScan",
  "splitReceivingPallet",
  "resolveReceivingPosition",
  "placeReceivingPallet",
  "confirmReceivingLinePlacement",
  // snake_case spellings a queue consumer might plausibly use
  "scan_receiving_pallet",
  "split_receiving_pallet",
  "place_receiving_pallet",
  "confirm_receiving_line_placement",
  "receiving_line_commit",
  "receiving_pallet_scan",
];

describe("receiving line loop is Tier 2 (online only)", () => {
  it.each(LOOP_ACTIONS)("%s is a Tier 2 action", (name) => {
    expect(isTierTwoOfflineAction(name)).toBe(true);
  });

  it.each(LOOP_ACTIONS)("%s is refused by offline admission", (name) => {
    const res = admitOfflineOperation({
      id: "11111111-1111-4111-8111-111111111111",
      capturedByUserId: "22222222-2222-4222-8222-222222222222",
      actionType: name,
      payload: { wrrId: "33333333-3333-4333-8333-333333333333", wrrItemId: "44444444-4444-4444-8444-444444444444" },
    });
    expect(res).toEqual({ ok: false, code: "offline_not_supported" });
  });

  it("the retired receiving scan policy is rejected at admission", () => {
    expect(isTierTwoOfflineAction("receiving_scan_observation")).toBe(false);
    expect(admitOfflineOperation({
      id: "11111111-1111-4111-8111-111111111111",
      capturedByUserId: "22222222-2222-4222-8222-222222222222",
      actionType: "receiving_scan_observation",
      payload: { wrrId: "33333333-3333-4333-8333-333333333333", wrrItemId: "44444444-4444-4444-8444-444444444444", barcode: "legacy" },
    })).toEqual({ ok: false, code: "offline_scan_workflow_retired" });
  });

  it("inherited object keys are not mistaken for Tier 1 policies", () => {
    expect(isTierTwoOfflineAction("constructor")).toBe(true);
    expect(isTierTwoOfflineAction("__proto__")).toBe(true);
  });
});
