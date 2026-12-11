"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, X, Search, PlusCircle, RefreshCw } from "@/components/ui/icons";

interface ScanDiscrepancyModalProps {
  isOpen: boolean;
  onClose: () => void;
  scannedBarcode?: string;
  reason?: string;
  contextType: "receiving" | "dispatch" | "transfer";
  contextRef?: string;
}

export function ScanDiscrepancyModal({
  isOpen,
  onClose,
  scannedBarcode,
  reason = "unknown_error",
  contextType,
  contextRef,
}: ScanDiscrepancyModalProps) {
  if (!isOpen) return null;

  const getDetails = (reasonCode: string) => {
    switch (reasonCode) {
      case "expiry_acknowledgement_required":
        return {
          title: "Expiry Review Required",
          description: "This dispatch includes past-expiry material allowed by its item policy, but the current review was not acknowledged.",
          recommendation: "Review the listed lots and expiry dates, enter a reason, and confirm dispatch again.",
          canEnroll: false,
        };
      case "expiry_review_stale":
        return {
          title: "Expiry Review Changed",
          description: "The date, item policy, or dispatch allocation changed after this review was shown.",
          recommendation: "Refresh this Pick List, review the affected material again, and confirm with a new acknowledgement.",
          canEnroll: false,
        };
      case "unknown_item":
        return {
          title: "Unregistered Item Barcode",
          description: "This barcode was not found in the Dyna-Serv Master Items database. The item must be enrolled before it can be received.",
          recommendation: "Enroll this item in Master Data or verify if the vendor used an internal part number.",
          canEnroll: true,
        };
      case "no_match":
        return {
          title: "Barcode Not on This Document",
          description: `This label does not belong to any item or lot listed on ${contextType === "receiving" ? "WRR" : "Pick List"} ${contextRef || ""}. It may have been printed for a different document.`,
          recommendation: contextType === "receiving"
            ? "Return to the WRR that printed this label, or print Unit Labels from the current WRR."
            : "Check whether this carton belongs to a different shipment or pick list.",
          canEnroll: false,
        };
      case "duplicate_unit_scan":
      case "duplicate":
        return {
          title: "Duplicate Unit Scan",
          description: "This specific carton or unit label has already been scanned and recorded in the system.",
          recommendation: "Ensure you are not scanning the same box twice. If this is a new physical box, verify if a duplicate QR code was printed.",
          canEnroll: false,
        };
      case "over_quantity":
        return {
          title: "Quantity Exceeds Expected Baseline",
          description: "All expected cartons/units for this line item have already been scanned.",
          recommendation: "If physical delivery has extra excess boxes, use the Overage Intake workflow or set aside for supervisor verification.",
          canEnroll: false,
        };
      case "fully_scanned":
        return {
          title: "Line Already Fully Scanned",
          description: "The receiving server reports that this item has already reached its expected carton quantity.",
          recommendation: "Refresh the receiving screen and continue with the next line. If cartons are still shown as remaining, report the WRR number to a supervisor so the quantities can be reconciled.",
          canEnroll: false,
        };
      case "stale_scan":
        return {
          title: "Scan State Changed",
          description: "Another scan updated this receiving line before this scan could be recorded.",
          recommendation: "Refresh the receiving screen and scan the next physical carton once.",
          canEnroll: false,
        };
      case "invalid_barcode":
        return {
          title: "Barcode Could Not Be Read",
          description: "The scanner submitted an empty or invalid barcode value.",
          recommendation: "Clean the label, keep the full code inside the scan area, and try again or enter the barcode manually.",
          canEnroll: false,
        };
      case "lot_number_required":
        return {
          title: "Lot Number Required",
          description: "This receiving line cannot be recorded until its physical lot number is entered.",
          recommendation: "Enter the lot number in Stage 1, then scan the carton or item again.",
          canEnroll: false,
        };
      case "lot_number_too_long":
        return {
          title: "Lot Number Too Long",
          description: "The lot number is longer than the receiving record allows.",
          recommendation: "Enter a lot number with 100 characters or fewer, then scan again.",
          canEnroll: false,
        };
      case "lot_number_mismatch":
        return {
          title: "Lot Number Does Not Match",
          description: "This receiving line already has a different lot number recorded.",
          recommendation: "Use the original lot number or ask a supervisor to correct the receiving record.",
          canEnroll: false,
        };
      case "flow_type_mismatch":
        return {
          title: "Inventory Model Mismatch",
          description: "The scanned item belongs to a different inventory model (e.g. VMI vs. Trading vs. Supplies) than this document.",
          recommendation: "Segregate this carton into the appropriate flow staging lane.",
          canEnroll: false,
        };
      case "pick_not_completed":
        return {
          title: "Pick Stage Not Complete",
          description: "This Pick List has not completed its approval and physical picking stage, so dispatch cannot be finalized yet.",
          recommendation: "Complete the Pick List approval, scan one matching QR for each committed location line, then confirm dispatch.",
          canEnroll: false,
        };
      case "invalid_status":
        return {
          title: "Dispatch Not Ready",
          description: "This Pick List is not currently in the dispatch scanning stage.",
          recommendation: "Refresh the page and follow the approval or picking step shown above.",
          canEnroll: false,
        };
      case "wrong_item":
      case "wrong_lot":
        return {
          title: "Incorrect Item / Lot Scanned",
          description: "The scanned box does not match the allocated Item Code or FIFO Lot Number for this pick list.",
          recommendation: "Return this box to its storage rack and verify the exact location and lot number shown on the pick list.",
          canEnroll: false,
        };
      default:
        return {
          title: "Scan Discrepancy Detected",
          description: `The scanned barcode could not be processed: ${reasonCode.replace(/_/g, " ")}.`,
          recommendation: "Verify the physical label and try scanning again, or contact a warehouse supervisor.",
          canEnroll: false,
        };
    }
  };

  const details = getDetails(reason);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="discrepancy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-white shadow-elevation-3">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-outline-variant/30 bg-status-held/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-status-held/20 text-status-held">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 id="discrepancy-modal-title" className="font-heading text-headline-sm font-bold text-on-surface">
                {details.title}
              </h3>
              <p className="font-body text-body-xs text-text-grey">Floor Scan Validation Error</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-text-grey hover:bg-surface-light-grey hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-brand-navy"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-4 p-4">
          {/* Scanned Barcode Display */}
          {scannedBarcode && (
            <div className="rounded-xl border border-outline-variant/40 bg-surface-light-grey/60 p-3">
              <span className="block font-label text-label-xs uppercase tracking-wider text-text-grey">
                Scanned Value / Barcode:
              </span>
              <span className="mt-1 block font-mono text-mono-md font-bold text-brand-navy break-all">
                {scannedBarcode}
              </span>
            </div>
          )}

          {/* Description & Explanation */}
          <div className="space-y-2">
            <p className="font-body text-body-md text-on-surface">
              {details.description}
            </p>
            <div className="rounded-lg border border-status-pending/40 bg-status-pending/5 p-3 shadow-sm">
              <p className="font-body text-body-sm font-semibold text-on-surface">
                Recommended Action:
              </p>
              <p className="mt-0.5 font-body text-body-sm text-text-grey">
                {details.recommendation}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Footer / Quick Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline-variant/30 bg-surface-light-grey/30 px-4 py-3">
          {details.canEnroll && (
            <Link
              href="/inventory"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-royal-blue px-4 font-label text-label font-bold text-surface-white hover:bg-brand-royal-blue/90 focus:outline-none focus:ring-2 focus:ring-brand-navy"
            >
              <PlusCircle className="h-4 w-4" />
              Enroll Item
            </Link>
          )}

          <Link
            href="/inventory?tab=stock-view"
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface-white px-4 font-label text-label font-semibold text-on-surface hover:bg-surface-light-grey focus:outline-none focus:ring-2 focus:ring-brand-navy"
          >
            <Search className="h-4 w-4" />
            Lookup Stock
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-5 font-label text-label font-bold text-surface-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-brand-navy"
          >
            <RefreshCw className="h-4 w-4" />
            Dismiss & Resume
          </button>
        </div>
      </div>
    </div>
  );
}
