import { describe, expect, it, vi } from "vitest";
import { listStockPalletTraceability } from "../pallet-monitoring";

describe("listStockPalletTraceability", () => {
  it("groups pallet manifest counts under each lot and current storage location", async () => {
    const execute = vi.fn().mockResolvedValue([
      {
        lot_id: "lot-1",
        pallet_id: "DSGC-PLT-000001",
        cartons: 3,
        available: 2,
        reserved: 1,
        locations: [{
          id: "loc-1",
          label: "A1-01",
          cartons: 3,
          quantity: 300,
          uom: "pcs",
        }],
      },
      {
        lot_id: "lot-1",
        pallet_id: "DSGC-PLT-000002",
        cartons: 2,
        available: 2,
        reserved: 0,
        locations: [{ id: "loc-2", label: "A1-02", cartons: 2, quantity: 200, uom: "pcs" }],
      },
    ]);

    const result = await listStockPalletTraceability({ execute });

    expect(result["lot-1"]).toEqual([
      expect.objectContaining({ palletId: "DSGC-PLT-000001", cartonCount: 3, available: 2, reserved: 1 }),
      expect.objectContaining({ palletId: "DSGC-PLT-000002", cartonCount: 2, locations: [expect.objectContaining({ label: "A1-02", quantity: 200, uom: "pcs" })] }),
    ]);
    expect(execute).toHaveBeenCalledOnce();
  });
});
