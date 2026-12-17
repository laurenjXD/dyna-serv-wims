// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PalletOnlyDispatchWorkspace } from "../_components/PalletOnlyDispatchWorkspace";

describe("PalletOnlyDispatchWorkspace accessible descriptions", () => {
  it("associates scan instructions and expected manifest quantities with their inputs", () => {
    render(<PalletOnlyDispatchWorkspace
      manifests={[{
        id: "manifest-1",
        palletId: "PAL-001",
        status: "frozen",
        lines: [{ itemId: "item-1", lotId: "lot-1", itemCode: "ITEM-1", lotNumber: "LOT-1", cartons: 4, quantity: 40 }],
        observations: [],
        matched: false,
        candidates: [],
        observe: vi.fn(),
        recordPrint: vi.fn().mockResolvedValue({ ok: true }),
      }]}
      allocations={[]}
      clientRequestId="request-1"
      create={vi.fn()}
      dispatch={vi.fn()}
      paused={false}
      pause={vi.fn()}
      resume={vi.fn()}
      expiryFields={null}
      expiryBlocked={false}
      releaseExpiry={vi.fn()}
    />);

    expect(screen.getByRole("textbox", { name: "Scanned outbound Pallet ID for pallet 1" }))
      .toHaveAccessibleDescription("Use a camera, handheld scanner, or type the Pallet ID. The scan must match this manifest.");
    expect(screen.getByLabelText("Cartons observed"))
      .toHaveAccessibleDescription("Expected: 4 cartons · 40 units");
    expect(screen.getByLabelText("Units observed"))
      .toHaveAccessibleDescription("Expected: 4 cartons · 40 units");
  });
});
