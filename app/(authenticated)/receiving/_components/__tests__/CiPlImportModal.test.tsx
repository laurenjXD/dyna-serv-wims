// @vitest-environment jsdom
//
// Box-vs-unit reconciliation on the CIPL import review.
//
// A CIPL quantity column may count cartons or base units, and the document's
// UOM is the only hint. The WRR line stores a base-unit total, so applying the
// document figure unreviewed receives a carton count as a piece count.
//
// Traceability:
//   specs/07-incoming-receiving/design.md §5.1 — expected line fields
//     (total units and carton quantity are distinct fields).
//   specs/00-steering/import-pipeline-audit-2026-12-11.md A6/A7.

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CiPlImportModal, type ImportedCiplLine } from "../CiPlImportModal";
import { uploadAndParseCiplDocument } from "@/lib/actions/receiving";
import type { ParsedCiplRow } from "@/lib/parsers/cipl-parser";

vi.mock("@/lib/actions/receiving", () => ({ uploadAndParseCiplDocument: vi.fn() }));

const item = {
  id: "item-1",
  defaultSupplierPartyId: "vendor-1",
  code: "ITEM-101",
  name: "Carrier tape",
  description: "Carrier tape",
  supplierItemCode: "ITEM-101",
  customerItemCode: "CUST-101",
  dsgcItemNumber: "DSGC-101",
  uom: "piece",
  volumeCbm: "0.0010",
  spq: 20,
  isPerishable: false,
};

function parseResultWith(row: ParsedCiplRow) {
  return { ok: true, fileName: "cipl.xlsx", header: { ciplReference: "INV-1" }, rows: [row], errors: [], warnings: [] };
}

async function importRow(row: ParsedCiplRow): Promise<{ onApply: ReturnType<typeof vi.fn> }> {
  vi.mocked(uploadAndParseCiplDocument).mockResolvedValue(
    { ok: true, path: null, parseResult: parseResultWith(row) } as never,
  );
  const onApply = vi.fn();
  render(
    <CiPlImportModal
      wrrId="11111111-1111-1111-1111-111111111111"
      itemOptions={[item]}
      onClose={vi.fn()}
      onApply={onApply}
    />,
  );

  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["x"], "cipl.xlsx")] } });
  await screen.findByText(/Extracted Line Items/i);
  return { onApply };
}

const applied = (onApply: ReturnType<typeof vi.fn>): ImportedCiplLine =>
  (onApply.mock.calls[0][1] as ImportedCiplLine[])[0];

describe("CIPL import quantity reconciliation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("treats a quantity stated in a carton UOM as cartons and applies the base-unit total", async () => {
    const { onApply } = await importRow({
      itemCode: "ITEM-101", lotNumber: "LOT-A", expectedQty: 5, uom: "BOX", disposition: "store",
    });

    expect(screen.getByLabelText(/Quantity unit for row 1/i)).toHaveValue("boxes");
    expect(screen.getByText("100 units")).toBeInTheDocument();
    expect(screen.getByText("5 cartons")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Apply Lines to WRR Form/i }));
    expect(applied(onApply)).toMatchObject({ expectedQty: "100", packageCount: "5" });
  });

  it("treats a quantity stated in a base UOM as base units", async () => {
    const { onApply } = await importRow({
      itemCode: "ITEM-101", lotNumber: "LOT-A", expectedQty: 100, uom: "PC", disposition: "store",
    });

    expect(screen.getByLabelText(/Quantity unit for row 1/i)).toHaveValue("units");

    fireEvent.click(screen.getByRole("button", { name: /Apply Lines to WRR Form/i }));
    expect(applied(onApply)).toMatchObject({ expectedQty: "100", packageCount: "5" });
  });

  it("carries the document carton count through instead of discarding it", async () => {
    const { onApply } = await importRow({
      itemCode: "ITEM-101", lotNumber: "LOT-A", packageCount: 7, spq: 20, uom: "BOX", disposition: "store",
    });

    fireEvent.click(screen.getByRole("button", { name: /Apply Lines to WRR Form/i }));
    expect(applied(onApply)).toMatchObject({ expectedQty: "140", packageCount: "7" });
  });

  it("lets the operator correct the unit when the document's UOM is wrong", async () => {
    const { onApply } = await importRow({
      itemCode: "ITEM-101", lotNumber: "LOT-A", expectedQty: 100, uom: "PC", disposition: "store",
    });

    fireEvent.change(screen.getByLabelText(/Quantity unit for row 1/i), { target: { value: "boxes" } });
    await waitFor(() => expect(screen.getByText("2,000 units")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Apply Lines to WRR Form/i }));
    expect(applied(onApply)).toMatchObject({ expectedQty: "2000", packageCount: "100" });
  });

  it("blocks apply while a mapped line has no resolvable quantity", async () => {
    await importRow({ itemCode: "ITEM-101", lotNumber: "LOT-A", uom: "BOX", disposition: "store" });

    expect(screen.getByRole("button", { name: /Apply Lines to WRR Form/i })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/no resolved quantity/i);

    fireEvent.change(screen.getByLabelText(/Quantity on document for row 1/i), { target: { value: "3" } });
    await waitFor(() => expect(screen.getByRole("button", { name: /Apply Lines to WRR Form/i })).toBeEnabled());
  });

  it("reports a document whose own quantity, carton count and pack size disagree", async () => {
    await importRow({
      itemCode: "ITEM-101", lotNumber: "LOT-A", expectedQty: 90, packageCount: 5, spq: 20, uom: "PC", disposition: "store",
    });

    expect(screen.getByText(/Document quantity 90 is not 5 × 20/i)).toBeInTheDocument();
  });

  it("adopts the enrolled pack size when the operator selects the item", async () => {
    const { onApply } = await importRow({
      itemCode: "UNKNOWN-9", lotNumber: "LOT-A", expectedQty: 4, uom: "BOX", disposition: "store",
    });

    expect(screen.getByRole("button", { name: /Apply Lines to WRR Form/i })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Master item for row 1/i), { target: { value: item.id } });

    await waitFor(() => expect(screen.getByText("80 units")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Apply Lines to WRR Form/i }));
    expect(applied(onApply)).toMatchObject({ expectedQty: "80", packageCount: "4" });
  });
});
