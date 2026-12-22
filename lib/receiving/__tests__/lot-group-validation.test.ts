// Unit tests for lot-group validation in lib/receiving/commit-validation.ts.
//
// Traceability:
//   specs/00-steering/receiving-lot-groups-and-location-customisation-amendment.md
//     R-LG-2 (exactly one lot number per committed group), R-LG-3 (several
//     groups per line), R-LG-6 (trimmed, non-empty, <= 100 chars, no repeated
//     lot+destination on a line), R-LG-7 (expected quantity is the control
//     total; shortage/overage shown before commit).
//   specs/07-incoming-receiving/tasks.md — Amendment 2026-12-10, Phase 2.
//
// Reconciliation semantics: Missing groups are the OS&D shortage and create no
// inventory (requirements.md 2026-09-02 amendment), so received quantity is
// storage + inspection. Shortage/overage are reported, not blocking.

import { describe, expect, it } from "vitest";
import { reconcileLotGroups, validateLotGroups, type LotGroupInput } from "../commit-validation";

const g = (over: Partial<LotGroupInput> = {}): LotGroupInput => ({
  lotNumber: "LOT-1",
  cartonCount: 2,
  quantity: 20,
  destination: "storage",
  ...over,
});

describe("validateLotGroups — per-group rules", () => {
  it("accepts a single valid group", () => {
    expect(validateLotGroups([g()], 20).ok).toBe(true);
  });

  it("requires at least one group (R-LG-2)", () => {
    const r = validateLotGroups([], 20);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/at least one lot group/i);
  });

  it("rejects an empty or whitespace-only lot number (R-LG-6)", () => {
    for (const lotNumber of ["", "   ", "\t"]) {
      const r = validateLotGroups([g({ lotNumber })], 20);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join(" ")).toMatch(/lot number is required/i);
    }
  });

  it("trims before measuring length and accepts exactly 100 characters (R-LG-6)", () => {
    expect(validateLotGroups([g({ lotNumber: `  ${"A".repeat(100)}  ` })], 20).ok).toBe(true);
    const r = validateLotGroups([g({ lotNumber: "A".repeat(101) })], 20);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/100 characters/);
  });

  it("rejects non-positive or fractional carton counts and quantities", () => {
    for (const bad of [{ cartonCount: 0 }, { cartonCount: -1 }, { cartonCount: 1.5 }, { quantity: 0 }, { quantity: 2.5 }]) {
      expect(validateLotGroups([g(bad)], 20).ok).toBe(false);
    }
  });

  it("rejects an unknown destination", () => {
    // @ts-expect-error deliberately invalid
    expect(validateLotGroups([g({ destination: "elsewhere" })], 20).ok).toBe(false);
  });

  it("rejects the same trimmed lot + destination twice on one line, case-sensitively (R-LG-6)", () => {
    const dup = validateLotGroups([g({ lotNumber: "L1" }), g({ lotNumber: " L1 " })], 40);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errors.join(" ")).toMatch(/entered twice/i);
    expect(validateLotGroups([g({ lotNumber: "L1" }), g({ lotNumber: "l1" })], 40).ok).toBe(true);
  });

  it("allows the same lot with different destinations, and different lots to the same destination (R-LG-3, R-LG-4)", () => {
    expect(
      validateLotGroups(
        [g({ lotNumber: "L1" }), g({ lotNumber: "L1", destination: "inspection", quantity: 10, cartonCount: 1 })],
        30,
      ).ok,
    ).toBe(true);
    expect(validateLotGroups([g({ lotNumber: "L1" }), g({ lotNumber: "L2" })], 40).ok).toBe(true);
  });

  it("collects every error rather than stopping at the first", () => {
    const r = validateLotGroups([g({ lotNumber: "" }), g({ lotNumber: "B", cartonCount: 0 })], 20);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("reconcileLotGroups — control total (R-LG-7)", () => {
  it("balanced when storage + inspection equals expected", () => {
    const r = reconcileLotGroups(
      [g({ quantity: 30 }), g({ lotNumber: "L2", destination: "inspection", quantity: 20 })],
      50,
    );
    expect(r).toMatchObject({ expectedQty: 50, receivedQty: 50, missingQty: 0, shortageQty: 0, overageQty: 0, balanced: true });
  });

  it("reports a shortage and counts Missing groups as recorded shortage, not received", () => {
    const r = reconcileLotGroups([g({ quantity: 30 }), g({ lotNumber: "L2", destination: "missing", quantity: 10 })], 50);
    expect(r).toMatchObject({ receivedQty: 30, missingQty: 10, shortageQty: 20, overageQty: 0, balanced: false });
  });

  it("reports an overage", () => {
    const r = reconcileLotGroups([g({ quantity: 60 })], 50);
    expect(r).toMatchObject({ receivedQty: 60, shortageQty: 0, overageQty: 10, balanced: false });
  });

  it("validateLotGroups returns the reconciliation without blocking on a mismatch", () => {
    const r = validateLotGroups([g({ quantity: 30 })], 50);
    expect(r.ok).toBe(true);
    expect(r.reconciliation).toMatchObject({ shortageQty: 20, balanced: false });
  });

  it("returns the reconciliation alongside errors too", () => {
    const r = validateLotGroups([g({ lotNumber: "" , quantity: 30 })], 50);
    expect(r.ok).toBe(false);
    expect(r.reconciliation.receivedQty).toBe(30);
  });
});
