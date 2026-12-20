// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PalletDigitalCartons } from "../PalletDigitalCartons";

describe("PalletDigitalCartons", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows quantity details while keeping internal IDs out of the operator view", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rows: [{
          cartonId: "DSGC-PLT-001-001",
          itemCode: "ITEM-1",
          lotNumber: "LOT-A",
          locationLabel: "A1-08",
          currentHandlingUnit: "DSGC-PLT-001",
          status: "available",
        }],
        hasMore: false,
      }),
    }));

    render(<PalletDigitalCartons palletId="DSGC-PLT-001" locationId="location-1" />);
    fireEvent.click(screen.getByRole("button", { name: "View internal carton records" }));

    expect(await screen.findByText("Carton quantity record")).toBeInTheDocument();
    expect(screen.getByText("ITEM-1 · Lot LOT-A · available")).toBeInTheDocument();
    expect(screen.getByText(/Internal IDs are hidden here/)).toBeInTheDocument();
    expect(screen.queryByText("DSGC-PLT-001-001")).not.toBeInTheDocument();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });
});
