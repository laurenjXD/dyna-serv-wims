"use client";

import React, { useState } from "react";
import { CheckCircle2, CheckSquare, Square } from "@/components/ui/icons";
import type { PickListItemRow } from "@/lib/db/queries/withdrawals";
import { reportPickListShortage } from "../../../_actions";

interface PickListInteractiveChecklistProps {
  items: PickListItemRow[];
  selectionCountByLine: Record<string, number>;
  alreadyDispatched: boolean;
  pickListId?: string;
  reportShortageAction?: (formData: FormData) => Promise<void>;
}

export function PickListInteractiveChecklist({
  items,
  selectionCountByLine,
  alreadyDispatched,
  pickListId,
  reportShortageAction,
}: PickListInteractiveChecklistProps) {
  // Local floor checklist state for physical picking
  const [checkedLines, setCheckedLines] = useState<Record<string, boolean>>({});

  const toggleCheck = (id: string) => {
    setCheckedLines((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const markAllChecked = () => {
    const allChecked: Record<string, boolean> = {};
    items.forEach((item) => {
      allChecked[item.id] = true;
    });
    setCheckedLines(allChecked);
  };

  const totalLines = items.length;
  const physicallyCheckedCount = items.filter(
    (item) => checkedLines[item.id] || (selectionCountByLine[item.id] ?? 0) >= item.numberOfBoxes
  ).length;

  return (
    <div className="space-y-4">
      {/* Floor Checklist Progress Header */}
      {!alreadyDispatched && totalLines > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EDF2FF] p-3">
          <div className="flex items-center gap-2">
            <span className="font-label text-label-xs font-bold uppercase text-brand-navy">
              Floor Picking Checklist:
            </span>
            <span className="font-mono text-body-md font-bold text-on-surface">
              {physicallyCheckedCount} of {totalLines} items picked
            </span>
          </div>
          <button
            type="button"
            onClick={markAllChecked}
            className="inline-flex min-h-14 items-center gap-1 rounded-lg border border-brand-navy/30 bg-surface-white px-3 font-label text-label-xs font-bold text-brand-navy hover:bg-brand-navy/5 focus:outline-hidden"
          >
            <CheckSquare size={14} />
            Check All Items
          </button>
        </div>
      )}

      {/* Items list */}
      <div className="space-y-3">
        {items.map((item) => {
          const scannedCount = selectionCountByLine[item.id] ?? 0;
          const scanComplete = scannedCount === item.numberOfBoxes;
          const isPhysicallyChecked = Boolean(checkedLines[item.id] || scanComplete);

          return (
            <div
              key={item.id}
              className={`flex items-start gap-3.5 rounded-xl border p-4 transition-all ${
                scanComplete
                  ? "border-status-available bg-status-available/10 shadow-xs"
                  : isPhysicallyChecked
                  ? "border-brand-royal-blue/30 bg-brand-royal-blue/5"
                  : "border-outline-variant/30 bg-surface-white hover:bg-surface-light-grey/40"
              }`}
            >
              {/* Interactive Checkbox for floor operators (56px minimum touch target for gloves) */}
              {!alreadyDispatched ? (
                <button
                  type="button"
                  onClick={() => toggleCheck(item.id)}
                  className="flex min-h-14 min-w-14 shrink-0 items-center justify-center rounded-xl transition-transform active:scale-95 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-navy"
                  aria-label={`Mark ${item.itemCode} as picked`}
                >
                  {scanComplete ? (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-status-available text-surface-white shadow-xs">
                      <CheckCircle2 size={22} className="stroke-[2.5]" />
                    </div>
                  ) : isPhysicallyChecked ? (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-royal-blue text-surface-white shadow-xs">
                      <CheckSquare size={22} className="stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-outline-variant/80 bg-surface-white hover:border-brand-navy/60">
                      <Square size={20} className="text-text-grey/40" />
                    </div>
                  )}
                </button>
              ) : (
                <div className="flex min-h-14 min-w-14 shrink-0 items-center justify-center">
                  <CheckCircle2 size={26} className="text-status-available" />
                </div>
              )}

              {/* Line Details */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-headline-sm font-bold text-on-surface">
                      {item.itemCode}
                    </span>
                    {item.customerItemCode && (
                      <span className="font-mono text-body-md text-text-grey">
                        (Cust: {item.customerItemCode})
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-xs font-bold uppercase tracking-wide ${
                      scanComplete
                        ? "bg-status-available/15 text-status-available"
                        : scannedCount > 0
                        ? "bg-brand-blue/15 text-brand-blue"
                        : isPhysicallyChecked
                        ? "bg-brand-royal-blue/15 text-brand-royal-blue"
                        : "bg-status-pending/15 text-status-pending"
                    }`}
                  >
                    {scanComplete
                      ? "Scanned & Verified"
                      : scannedCount > 0
                      ? `Scanning (${scannedCount}/${item.numberOfBoxes})`
                      : isPhysicallyChecked
                      ? "Picked (Awaiting Scan)"
                      : "To Pick"}
                  </span>
                </div>

                <p className="mt-1 font-body text-body-md text-on-surface">
                  {item.itemDescription ?? item.itemCode}
                </p>

                {/* Lot, Qty & Location Grid */}
                <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-body-md sm:grid-cols-6">
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Lot Number</span>
                    <span className="font-bold text-on-surface">{item.lotNumber}</span>
                  </div>
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Location</span>
                    <span className="font-bold text-brand-navy">{item.locationLabel}</span>
                  </div>
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Pick Qty</span>
                    <span className="font-bold text-on-surface">{item.qty.toLocaleString()} PCS</span>
                  </div>
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Boxes</span>
                    <span className="font-bold text-on-surface">{scannedCount} / {item.numberOfBoxes} verified</span>
                  </div>
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Mfg. Date</span>
                    <span className="font-bold text-on-surface">{item.manufactureDate ?? "—"}</span>
                  </div>
                  <div className="rounded-lg bg-surface-light-grey/60 px-2.5 py-1.5">
                    <span className="text-text-grey block font-label text-label-xs uppercase">Expiry Date</span>
                    <span className="font-bold text-on-surface">{item.expiryDate ?? "—"}</span>
                  </div>
                </div>

                {/* Shortage Reporting Form */}
                {!alreadyDispatched && scannedCount < item.numberOfBoxes && (
                  <details className="mt-2 text-body-md text-text-grey">
                    <summary className="cursor-pointer text-status-held hover:underline">
                      Report missing physical stock at location
                    </summary>
                    <form
                      action={reportShortageAction ?? reportPickListShortage}
                      className="mt-2 flex flex-wrap items-center gap-2"
                    >
                      {pickListId && <input type="hidden" name="pickListId" value={pickListId} />}
                      <input type="hidden" name="shortageLineId" value={item.id} />
                      <label className="text-body-md font-semibold text-on-surface">
                        Actual units found:
                      </label>
                      <input
                        type="number"
                        name="actualFoundQty"
                        defaultValue={scannedCount * (item.spq ?? 1)}
                        min={0}
                        max={item.qty}
                        className="min-h-14 w-24 rounded border border-outline-variant/60 bg-surface-white px-2 font-mono text-body-md text-on-surface"
                      />
                      <button
                        type="submit"
                        className="min-h-14 rounded-lg bg-status-held px-3 font-label text-body-md font-bold text-surface-white hover:bg-status-held/90"
                      >
                        Update Pick Qty
                      </button>
                    </form>
                  </details>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
