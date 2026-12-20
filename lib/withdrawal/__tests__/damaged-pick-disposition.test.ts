import { describe, expect, it } from "vitest";
import { hasTerminalDamagedPickDisposition } from "../damaged-pick-disposition";

const validEvidence = {
  cartonsDamaged: 2,
  quantityDamaged: 20,
  inspectionCaseId: "case-1",
  caseStatus: "failed",
  caseContext: "outbound",
  caseAllocationId: "allocation-1",
  caseHeldCartons: 2,
  caseHeldQuantity: 20,
  dispositions: [{ type: "write_off", quantity: 20 }],
};

describe("hasTerminalDamagedPickDisposition", () => {
  it("allows non-damaged source allocations through the existing alternate gate", () => {
    expect(hasTerminalDamagedPickDisposition({
      cartonsDamaged: 0, quantityDamaged: 0, inspectionCaseId: null,
    }, "allocation-1")).toBe(true);
  });

  it.each([
    ["open case", { caseStatus: "open" }],
    ["wrong context", { caseContext: "transfer" }],
    ["different source allocation", { caseAllocationId: "allocation-2" }],
    ["held quantity mismatch", { caseHeldQuantity: 10 }],
    ["hold only", { dispositions: [{ type: "hold", quantity: 20 }] }],
    ["partial disposition", { dispositions: [{ type: "write_off", quantity: 10 }] }],
  ])("blocks a damaged alternate after %s", (_label, patch) => {
    expect(hasTerminalDamagedPickDisposition({ ...validEvidence, ...patch }, "allocation-1")).toBe(false);
  });

  it("allows write-off and return-to-party only for the exact held quantity", () => {
    expect(hasTerminalDamagedPickDisposition({ ...validEvidence,
      dispositions: [{ type: "return_to_party", quantity: 20 }],
    }, "allocation-1")).toBe(true);
  });
});
