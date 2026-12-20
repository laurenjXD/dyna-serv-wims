// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PalletMonitoringTable } from "../PalletMonitoringTable";
import type { PalletEventRow, PalletMonitorRow } from "@/lib/db/queries/pallet-monitoring";

const pallet: PalletMonitorRow = {
  id: "pallet-db-id",
  palletId: "DSGC-PLT-20261220-000001",
  handlingUnitType: "pallet",
  status: "active",
  organizationName: "Example Organization",
  wrrNumber: "WRR-20261220-123456",
  receivedAt: new Date("2026-12-20T08:00:00Z"),
  originalCartons: 5,
  onHandCartons: 3,
  availableCartons: 2,
  reservedCartons: 1,
  currentLocations: [
    { id: "location-a", label: "A1-01", cartons: 2 },
    { id: "location-b", label: "A1-02", cartons: 1 },
  ],
  locationAllocations: [
    { itemId: "item-a", itemCode: "ITEM-A", lotId: "lot-a", lotNumber: "LOT-A", locationId: "location-a", label: "A1-01", cartons: 2 },
    { itemId: "item-a", itemCode: "ITEM-A", lotId: "lot-a", lotNumber: "LOT-A", locationId: "location-b", label: "A1-02", cartons: 1 },
  ],
  contents: [
    { itemId: "item-a", itemCode: "ITEM-A", itemName: "Material A", lotId: "lot-a", lotNumber: "LOT-A", expiryDate: null, cartons: 3 },
  ],
};

const event: PalletEventRow = {
  eventType: "receiving_placed",
  eventData: { location: "A1-01", cartonId: "DSGC-PLT-20261220-000001-001" },
  createdAt: new Date("2026-12-20T08:00:00Z"),
  actorName: "Warehouse user",
};

describe("PalletMonitoringTable", () => {
  it("expands mixed pallet traceability, split item/lot locations, reservations, and QR access", () => {
    render(<PalletMonitoringTable rows={[pallet]} events={{ [pallet.palletId]: [event] }} total={1} page={1} pageSize={50} query="" />);

    expect(screen.getByText(pallet.palletId)).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2 available")).toBeInTheDocument();
    expect(screen.getByText("1 reserved")).toBeInTheDocument();
    expect(screen.queryByText("Material A")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: `Show details for pallet ${pallet.palletId}` }));

    expect(screen.getByRole("button", { name: `Hide details for pallet ${pallet.palletId}` })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Locations: A1-01 \(2\) · A1-02 \(1\)/)).toBeInTheDocument();
    expect(screen.getByText("receiving placed")).toBeInTheDocument();
    expect(screen.queryByText(/cartonId:/i)).not.toBeInTheDocument();
    expect(screen.queryByText("DSGC-PLT-20261220-000001-001")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Pallet QR" })).toHaveAttribute(
      "href",
      `/inventory/pallets/${encodeURIComponent(pallet.palletId)}`,
    );
    expect(screen.getByRole("link", { name: "View Pallet QR" }).className).toContain("min-h-11");
  });

  it("uses a native disclosure button with an accessible expanded state", () => {
    render(<PalletMonitoringTable rows={[pallet]} events={{}} total={1} page={1} pageSize={50} query="" />);
    const button = screen.getByRole("button", { name: `Show details for pallet ${pallet.palletId}` });
    expect(button.tagName).toBe("BUTTON");
    expect(button.className).toContain("min-h-11");
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: `Hide details for pallet ${pallet.palletId}` })).toBeInTheDocument();
  });
});
