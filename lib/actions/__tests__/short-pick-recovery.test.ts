import { describe, expect, it } from "vitest";
import { canReserveRecoveryCartons, splitDemandForRecovery } from "@/lib/withdrawal/short-pick-recovery";

describe("short-pick alternate candidate availability", () => {
  it("allows a request only when the candidate pallet has the complete missing carton quantity", () => {
    expect(canReserveRecoveryCartons(4, 4)).toBe(true);
    expect(canReserveRecoveryCartons(5, 4)).toBe(true);
    expect(canReserveRecoveryCartons(3, 4)).toBe(false);
    expect(canReserveRecoveryCartons(0, 1)).toBe(false);
  });

  it("rejects invalid, fractional, or negative quantities", () => {
    expect(canReserveRecoveryCartons(-1, 1)).toBe(false);
    expect(canReserveRecoveryCartons(2.5, 1)).toBe(false);
    expect(canReserveRecoveryCartons(2, 0)).toBe(false);
  });

  it("splits a customer demand into picked/source and approved alternate lines using SPQ", () => {
    expect(splitDemandForRecovery(500, 5, 100, 2)).toEqual({
      originalUnits: 300,
      originalCartons: 3,
      alternateUnits: 200,
      alternateCartons: 2,
    });
    expect(splitDemandForRecovery(300, 3, 100, 3)).toEqual({
      originalUnits: 0,
      originalCartons: 0,
      alternateUnits: 300,
      alternateCartons: 3,
    });
    expect(splitDemandForRecovery(301, 3, 100, 1)).toBeNull();
  });
});
