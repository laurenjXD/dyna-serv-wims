// Traceability: error-message-writing-guide.md; screen-change-plan-receiving-picking.md §4.
import { describe, expect, it } from "vitest";
import { commitmentEffects, floorErrors, floorLabels, floorSuccess } from "@/components/floor/scan-flow-copy";

describe("floorErrors exact copy", () => {
  it("wrongItem", () =>
    expect(floorErrors.wrongItem({ scanned: "ABC", expected: "Item X" })).toEqual({
      what: "Wrong item scanned",
      why: "ABC is not the item for this line (Item X).",
      next: "Rescan the correct item.",
    }));
  it("wrongPallet", () =>
    expect(floorErrors.wrongPallet({ scanned: "P1", expected: "P2" })).toEqual({
      what: "Wrong pallet scanned",
      why: "Pallet P1 is not the pallet for this stop.",
      next: "Scan pallet P2.",
    }));
  it("duplicatePallet", () =>
    expect(floorErrors.duplicatePallet({ palletId: "P1" })).toEqual({
      what: "Pallet already scanned",
      why: "Pallet P1 was already scanned for this line.",
      next: "Scan the next pallet.",
    }));
  it("positionOccupied", () =>
    expect(floorErrors.positionOccupied({ position: "A-01", palletId: "P9" })).toEqual({
      what: "Position is occupied",
      why: "A-01 already holds pallet P9. A position holds one pallet.",
      next: "Scan an empty position.",
    }));
  it("positionWrongType", () =>
    expect(floorErrors.positionWrongType({ position: "A-01" })).toEqual({
      what: "Position can't take this pallet",
      why: "A-01 is not set up for this kind of pallet.",
      next: "Scan another position.",
    }));
  it("overQuantity", () =>
    expect(floorErrors.overQuantity({ counted: 12, expected: 10, unit: "pcs" })).toEqual({
      what: "Count is over the expected quantity",
      why: "You counted 12 pcs; 10 pcs is expected.",
      next: "Recount, or record the difference for a supervisor.",
    }));
  it("offlineBlocked", () =>
    expect(floorErrors.offlineBlocked({ action: "confirm placement" })).toEqual({
      what: "Can't confirm placement while offline",
      why: "This is only recorded once the server confirms it. Nothing was saved.",
      next: "Reconnect, then try again.",
    }));
  it("notConfirmed", () =>
    expect(floorErrors.notConfirmed({ action: "confirm placement" })).toEqual({
      what: "Confirm placement not confirmed",
      why: "We couldn't confirm it, so don't assume it was recorded.",
      next: "Check the status, then tap Confirm placement again only if it isn't recorded.",
    }));
  it("shortfallBlocksDispatch", () =>
    expect(floorErrors.shortfallBlocksDispatch({ item: "Widget", short: 4, unit: "pcs" })).toEqual({
      what: "Dispatch is blocked",
      why: "Widget is short by 4 pcs. A line can't be dispatched with a shortfall.",
      next: "Ask a supervisor to approve an alternate pallet.",
    }));
  it("wrongLine", () =>
    expect(floorErrors.wrongLine({ scanned: "XYZ" })).toEqual({
      what: "Wrong line scanned",
      why: "XYZ is not a line on this pick list.",
      next: "Scan an item from this pick list.",
    }));
  it("unapprovedAlternate", () =>
    expect(floorErrors.unapprovedAlternate({ palletId: "P3" })).toEqual({
      what: "Alternate pallet not approved",
      why: "Pallet P3 can't be used until a supervisor approves it.",
      next: "Request approval, or scan the pallet shown for this stop.",
    }));
  it("selfApproval", () =>
    expect(floorErrors.selfApproval()).toEqual({
      what: "You can't approve your own request",
      why: "Approvals need a different supervisor.",
      next: "Ask another supervisor to review it.",
    }));
  it("staleApproval", () =>
    expect(floorErrors.staleApproval()).toEqual({
      what: "Request is no longer current",
      why: "It was decided or changed after this screen loaded.",
      next: "Refresh to see the current status.",
    }));
});

describe("floorErrors writing-guide hygiene", () => {
  const all = [
    floorErrors.wrongItem({ scanned: "A", expected: "B" }),
    floorErrors.wrongPallet({ scanned: "A", expected: "B" }),
    floorErrors.duplicatePallet({ palletId: "A" }),
    floorErrors.positionOccupied({ position: "A", palletId: "B" }),
    floorErrors.positionWrongType({ position: "A" }),
    floorErrors.overQuantity({ counted: 2, expected: 1, unit: "pcs" }),
    floorErrors.offlineBlocked({ action: "dispatch" }),
    floorErrors.notConfirmed({ action: "dispatch" }),
    floorErrors.shortfallBlocksDispatch({ item: "I", short: 1, unit: "pcs" }),
    floorErrors.wrongLine({ scanned: "A" }),
    floorErrors.unapprovedAlternate({ palletId: "A" }),
    floorErrors.selfApproval(),
    floorErrors.staleApproval(),
  ];
  it.each(all.map((e, i) => [i, e] as const))("error #%i avoids the word 'server' unless it is offlineBlocked", (i, e) => {
    const isOffline = i === 6;
    const text = `${e.what} ${e.why} ${e.next}`;
    if (isOffline) expect(text).toMatch(/server/i);
    else expect(text).not.toMatch(/server/i);
  });

  it.each(all.map((e, i) => [i, e] as const))("error #%i has non-empty parts and no banned phrasing", (_i, e) => {
    for (const part of [e.what, e.why, e.next]) {
      expect(part.trim().length).toBeGreaterThan(0);
      expect(part).not.toMatch(
        /error occurred|something went wrong|oops|exception|sql|constraint|violat|stack|undefined|null|\[object/i,
      );
    }
  });
});

describe("floorSuccess exact copy", () => {
  it("placementConfirmed", () =>
    expect(floorSuccess.placementConfirmed({ palletId: "P1", position: "A-01" })).toEqual({
      message: "Placement confirmed: pallet P1 is in A-01.",
      next: "Scan the next pallet.",
    }));
  it("stopConfirmed (not last)", () =>
    expect(floorSuccess.stopConfirmed({ position: 2, total: 5, count: 3, unit: "pcs", palletId: "P1" })).toEqual({
      message: "Stop 2 of 5 confirmed: 3 pcs taken from pallet P1.",
      next: "Go to the next stop.",
    }));
  it("stopConfirmed (last stop)", () =>
    expect(
      floorSuccess.stopConfirmed({ position: 5, total: 5, count: 3, unit: "pcs", palletId: "P1" }).next,
    ).toBe("Review the pick list before dispatch."));
  it("dispatchConfirmed", () =>
    expect(floorSuccess.dispatchConfirmed({ pickList: "PL-1" })).toEqual({
      message: "Dispatch confirmed for PL-1.",
      next: "Open the acknowledgement receipt.",
    }));
  it("dispatchConfirmedDocumentFailed", () =>
    expect(floorSuccess.dispatchConfirmedDocumentFailed({ pickList: "PL-1" })).toEqual({
      message: "Dispatch confirmed for PL-1. The acknowledgement receipt is not ready.",
      next: "Retry the receipt.",
    }));
  it("storeConfirmed", () =>
    expect(floorSuccess.storeConfirmed({ palletId: "P1", position: "A-01" })).toEqual({
      message: "Stored: pallet P1 is in A-01 and available.",
      next: "Scan the next pallet.",
    }));
  it("approvalRequested", () =>
    expect(floorSuccess.approvalRequested()).toEqual({
      message: "Request sent for approval. The line stays open until a supervisor decides.",
      next: "Continue with the next stop.",
    }));
  it("approvalApproved", () =>
    expect(floorSuccess.approvalApproved({ palletId: "P1" })).toEqual({
      message: "Alternate pallet P1 approved.",
      next: "Pick from pallet P1.",
    }));
  it("approvalRejected", () =>
    expect(floorSuccess.approvalRejected()).toEqual({
      message: "Request rejected. The line stays open.",
      next: "Ask the picker to use the original pallet.",
    }));

  it("success copy never says queued, pending or syncing", () => {
    const all = [
      floorSuccess.placementConfirmed({ palletId: "P", position: "A" }),
      floorSuccess.stopConfirmed({ position: 1, total: 2, count: 1, unit: "u", palletId: "P" }),
      floorSuccess.stopConfirmed({ position: 2, total: 2, count: 1, unit: "u", palletId: "P" }),
      floorSuccess.dispatchConfirmed({ pickList: "PL" }),
      floorSuccess.dispatchConfirmedDocumentFailed({ pickList: "PL" }),
      floorSuccess.storeConfirmed({ palletId: "P", position: "A" }),
      floorSuccess.approvalRequested(),
      floorSuccess.approvalApproved({ palletId: "P" }),
      floorSuccess.approvalRejected(),
    ];
    for (const s of all) expect(`${s.message} ${s.next}`).not.toMatch(/queued|pending|syncing/i);
  });
});

describe("floorLabels", () => {
  it("statusPending differs from stopPending", () => {
    expect(floorLabels.statusPending).not.toBe(floorLabels.stopPending);
    expect(floorLabels.stopPending).toBe("Not started");
  });
});

describe("commitmentEffects exact copy", () => {
  it("dispatch pluralises", () =>
    expect(commitmentEffects.dispatch({ count: 1, lines: 1 })).toBe(
      "Dispatching removes 1 unit across 1 line from stock and can't be undone.",
    ));
  it("confirm_placement", () =>
    expect(commitmentEffects.confirm_placement({ count: 10, unit: "pcs", item: "Widget", position: "A-01" })).toBe(
      "Confirming records 10 pcs of Widget as received into A-01; it can't be undone on this screen.",
    ));
  it("dispatch", () =>
    expect(commitmentEffects.dispatch({ count: 40, lines: 3 })).toBe(
      "Dispatching removes 40 units across 3 lines from stock and can't be undone.",
    ));
  it("store", () =>
    expect(commitmentEffects.store({ palletId: "P1", position: "A-01" })).toBe(
      "Storing puts pallet P1 in A-01 and makes its stock available.",
    ));
});
