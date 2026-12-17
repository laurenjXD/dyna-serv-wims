import { describe, expect, it } from "vitest";
import { hasPickedQuantity, isResolvedPickAllocation } from "../pallet-pick-conservation";

describe("pallet pick conservation before dispatch", () => {
  it("accepts a fully picked allocation", () => {
    expect(isResolvedPickAllocation({ status: "picked", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 5, quantityPicked: 50, cartonsReleased: 0, quantityReleased: 0 })).toBe(true);
  });

  it("accepts an accounted short source and dispatches only its actual pick", () => {
    const row = { status: "short", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 2, quantityPicked: 20, cartonsReleased: 3, quantityReleased: 30, pickCondition: "missing" as const, recoveryApplied: true };
    expect(isResolvedPickAllocation(row)).toBe(true);
    expect(hasPickedQuantity(row)).toBe(true);
  });

  it("rejects an unresolved or non-conserving short source", () => {
    expect(isResolvedPickAllocation({ status: "short", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 2, quantityPicked: 20, cartonsReleased: 2, quantityReleased: 20 })).toBe(false);
    expect(isResolvedPickAllocation({ status: "reserved", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 2, quantityPicked: 20, cartonsReleased: 3, quantityReleased: 30 })).toBe(false);
  });

  it("keeps a fully released zero-pick source out of outbound manifests", () => {
    const row = { status: "short", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 0, quantityPicked: 0, cartonsReleased: 5, quantityReleased: 50, pickCondition: "missing" as const, recoveryApplied: true };
    expect(isResolvedPickAllocation(row)).toBe(true);
    expect(hasPickedQuantity(row)).toBe(false);
  });

  it("keeps damaged picks blocked even when carton quantities reconcile", () => {
    expect(isResolvedPickAllocation({ status: "short", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 5,
      quantityPicked: 50, cartonsReleased: 0, quantityReleased: 0, pickCondition: "damaged" })).toBe(false);
  });

  it("requires the approved alternate to be applied before a short source is complete", () => {
    expect(isResolvedPickAllocation({ status: "short", cartonsReserved: 5, quantityReserved: 50, cartonsPicked: 2,
      quantityPicked: 20, cartonsReleased: 3, quantityReleased: 30, pickCondition: "missing" })).toBe(false);
  });
});
