"use client";

// Transfer line items — dynamic list of transfer line inputs.
//
// Traceability:
//   specs/11-transfer-and-inspection/design.md §2 (transfer_lines fields)
//   specs/11-transfer-and-inspection/requirements.md R1.2 — request SHALL identify
//     item, lot, inventory model, quantity, source/destination.
//   specs/00-steering/ui-ux-design-plan.md §9 (forms), §3 (touch targets h-11)
//
// Manages a stateful array of lines. Each line is rendered as a group of
// form inputs named `line_N_fieldName`. A hidden `lineCount` input tells the
// server action how many lines to parse.

import { useState } from "react";
import { Camera, X } from "@/components/ui/icons";
import { MobileQRScanner } from "@/components/barcode/MobileQRScanner";

interface LineState {
  lotId: string;
  itemId: string;
  qtyRequested: string;
}

const EMPTY_LINE: LineState = {
  lotId: "",
  itemId: "",
  qtyRequested: "",
};

export function TransferLineItems({
  initialLines,
}: {
  initialLines?: LineState[];
}) {
  const [lines, setLines] = useState<LineState[]>(
    initialLines && initialLines.length > 0 ? initialLines : [{ ...EMPTY_LINE }]
  );
  const [scanTarget, setScanTarget] = useState<{
    index: number;
    field: "lotId" | "itemId";
  } | null>(null);

  function addLine() {
    setLines((prev) => [...prev, { ...EMPTY_LINE }]);
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function updateLine(index: number, field: keyof LineState, value: string) {
    setLines((prev) =>
      prev.map((line, i) =>
        i === index ? { ...line, [field]: value } : line
      )
    );
  }

  function handleScan(payload: string) {
    if (!scanTarget) return;
    updateLine(scanTarget.index, scanTarget.field, payload);
    setScanTarget(null);
  }

  return (
    <div className="space-y-4">
      {/* Hidden lineCount — consumed by the server action to know how many lines to parse */}
      <input type="hidden" name="lineCount" value={lines.length} />

      {lines.map((line, index) => (
        <div
          key={index}
          className="rounded-xl border border-outline-variant/30 bg-surface-white p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-label text-label text-brand-navy">
              Line {index + 1}
            </span>
            {lines.length > 1 && (
              <button
                type="button"
                onClick={() => removeLine(index)}
                className="inline-flex h-11 items-center rounded bg-status-held px-3 font-label text-label text-surface-white hover:opacity-90 focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
              >
                Remove
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Workers use the business lot number; the server resolves it to the internal UUID. */}
            <div>
              <label
                htmlFor={`line-${index}-lotId`}
                className="block font-label text-label text-text-grey"
              >
                Lot Number / Scan{" "}
                <span aria-hidden="true" className="text-brand-red">
                  *
                </span>
                <span className="sr-only">(required)</span>
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id={`line-${index}-lotId`}
                  name={`line_${index}_lotId`}
                  type="text"
                  required
                  value={line.lotId}
                  onChange={(e) => updateLine(index, "lotId", e.target.value)}
                  placeholder="Scan or enter lot number"
                  className="h-11 min-w-0 flex-1 rounded border border-outline-variant/30 bg-surface-white px-3 font-mono text-mono-md text-on-surface placeholder:font-body placeholder:text-status-neutral focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
                />
                <button
                  type="button"
                  onClick={() => setScanTarget({ index, field: "lotId" })}
                  aria-label={`Scan lot for line ${index + 1}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-outline-variant bg-surface-light-grey text-brand-navy hover:bg-surface focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
                >
                  <Camera size={19} />
                </button>
              </div>
            </div>

            {/* Workers use the item code/barcode; the server resolves it to the internal UUID. */}
            <div>
              <label
                htmlFor={`line-${index}-itemId`}
                className="block font-label text-label text-text-grey"
              >
                Item Code / Scan{" "}
                <span aria-hidden="true" className="text-brand-red">
                  *
                </span>
                <span className="sr-only">(required)</span>
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id={`line-${index}-itemId`}
                  name={`line_${index}_itemId`}
                  type="text"
                  required
                  value={line.itemId}
                  onChange={(e) => updateLine(index, "itemId", e.target.value)}
                  placeholder="Scan barcode or enter item code"
                  className="h-11 min-w-0 flex-1 rounded border border-outline-variant/30 bg-surface-white px-3 font-mono text-mono-md text-on-surface placeholder:font-body placeholder:text-status-neutral focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
                />
                <button
                  type="button"
                  onClick={() => setScanTarget({ index, field: "itemId" })}
                  aria-label={`Scan item for line ${index + 1}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-outline-variant bg-surface-light-grey text-brand-navy hover:bg-surface focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
                >
                  <Camera size={19} />
                </button>
              </div>
            </div>

            {/* Qty Requested — required; must be > 0 */}
            <div>
              <label
                htmlFor={`line-${index}-qtyRequested`}
                className="block font-label text-label text-text-grey"
              >
                Qty Requested{" "}
                <span aria-hidden="true" className="text-brand-red">
                  *
                </span>
                <span className="sr-only">(required)</span>
              </label>
              <input
                id={`line-${index}-qtyRequested`}
                name={`line_${index}_qtyRequested`}
                type="number"
                required
                min="0.0001"
                step="0.0001"
                value={line.qtyRequested}
                onChange={(e) =>
                  updateLine(index, "qtyRequested", e.target.value)
                }
                placeholder="0"
                className="mt-1 h-11 w-full rounded border border-outline-variant/30 bg-surface-white px-3 font-mono text-mono-md text-on-surface placeholder:font-body placeholder:text-status-neutral focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
              />
            </div>
          </div>
        </div>
      ))}

      {/* Add Line button — §9 secondary button style */}
      <button
        type="button"
        onClick={addLine}
        className="inline-flex h-11 items-center justify-center rounded border-2 border-outline-variant px-4 font-label text-label text-brand-navy hover:bg-surface-light-grey focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
      >
        + Add Line
      </button>

      {scanTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-lg rounded-t-2xl bg-surface-white p-4 shadow-elevation-3 sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-data-display font-bold text-on-surface">
                  Scan {scanTarget.field === "itemId" ? "Item" : "Lot"}
                </h2>
                <p className="font-body text-body-sm text-text-grey">
                  Align the barcode or QR code inside the frame.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScanTarget(null)}
                aria-label="Close scanner"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface-light-grey text-on-surface focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
              >
                <X size={20} />
              </button>
            </div>
            <MobileQRScanner onScan={handleScan} />
          </div>
        </div>
      )}
    </div>
  );
}
