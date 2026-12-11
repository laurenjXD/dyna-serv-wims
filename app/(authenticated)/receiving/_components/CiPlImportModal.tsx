"use client";

import { useState } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, X, Check, Sparkles } from "@/components/ui/icons";
import type { WrrItemOption } from "@/lib/db/queries/items";
import type { CiplParseResult } from "@/lib/parsers/cipl-parser";
import { isCartonUom } from "@/lib/parsers/cipl-parser";
import { isAutomaticIdentity, matchItemAgainstCatalog } from "@/lib/parsers/item-matcher";
import { uploadAndParseCiplDocument } from "@/lib/actions/receiving";

export interface ImportedCiplLine {
  itemId: string;
  customerItemCode: string;
  description?: string;
  lotNumber: string;
  mfgDate: string;
  expiryDate: string;
  /** Always a base-unit total, resolved from the reviewed quantity and unit. */
  expectedQty: string;
  /** Cartons, when the reviewed quantity resolves to a whole carton count. */
  packageCount?: string;
  unitCbm?: string;
  uom: string;
  remarks: string;
  disposition: "store" | "inspect";
}

type QuantityUnit = "boxes" | "units";

interface EditedRow {
  itemId: string;
  itemCodeDisplay: string;
  customerItemCode: string;
  description: string;
  lotNumber: string;
  mfgDate: string;
  expiryDate: string;
  /** The quantity as written on the document, counted in `quantityUnit`. */
  quantity: string;
  quantityUnit: QuantityUnit;
  spq: string;
  unitCbm: string;
  uom: string;
  remarks: string;
  disposition: "store" | "inspect";
  /** Set when the document's own quantity, carton count and SPQ disagree. */
  documentConflict: string | null;
  matchScore: number;
  matchReason: string;
  matchConfidence: "high" | "medium" | "low" | "none";
  suggestedItems: { id: string; code: string; name: string; score: number; reason: string }[];
}

/**
 * Resolves a reviewed row to the base-unit total the WRR stores, plus the
 * carton count where the quantity divides evenly.
 *
 * A CIPL quantity column may count cartons or base units and the document's
 * UOM is the only hint, so the unit is an explicit operator choice here rather
 * than an assumption — the WRR line stores total units, and getting this wrong
 * silently receives a carton count as a piece count.
 */
function resolveQuantity(row: Pick<EditedRow, "quantity" | "quantityUnit" | "spq">): {
  totalUnits?: number;
  cartons?: number;
} {
  const quantity = Number(row.quantity);
  const spq = Number(row.spq);
  const spqIsUsable = Number.isInteger(spq) && spq > 0;

  if (!Number.isInteger(quantity) || quantity <= 0) return {};

  if (row.quantityUnit === "boxes") {
    return spqIsUsable ? { totalUnits: quantity * spq, cartons: quantity } : {};
  }

  return {
    totalUnits: quantity,
    cartons: spqIsUsable && quantity % spq === 0 ? quantity / spq : undefined,
  };
}

interface CiPlImportModalProps {
  wrrId: string;
  itemOptions: WrrItemOption[];
  onClose: () => void;
  onApply: (
    header: CiplParseResult["header"],
    lines: ImportedCiplLine[],
    /**
     * Storage path of the uploaded CIPL object, so the WRR this import
     * populates records the document it was parsed from. Null when the object
     * could not be stored — the lines still apply; only the link is missing.
     */
    ciplFilePath: string | null,
  ) => void;
}

export function CiPlImportModal({ wrrId, itemOptions, onClose, onApply }: CiPlImportModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<CiplParseResult | null>(null);
  const [editedHeader, setEditedHeader] = useState<{
    ciplReference: string;
    invoiceDate: string;
    ipNumber: string;
    mawbMbl: string;
  }>({
    ciplReference: "",
    invoiceDate: "",
    ipNumber: "",
    mawbMbl: "",
  });
  const [editedRows, setEditedRows] = useState<EditedRow[]>([]);
  // The uploaded object's Storage path, carried to the WRR form so the created
  // document links back to the file it was parsed from instead of leaving the
  // object unreferenced in the private bucket.
  const [ciplFilePath, setCiplFilePath] = useState<string | null>(null);

  async function handleFileSelect(selectedFile: File) {
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.set("file", selectedFile);

    const res = await uploadAndParseCiplDocument(wrrId, formData);
    setLoading(false);

    if (!res.ok || !res.parseResult) {
      setError(res.error || "Failed to process document.");
      return;
    }

    setParseResult(res.parseResult);
    setCiplFilePath(res.path ?? null);
    setEditedHeader({
      ciplReference: res.parseResult.header.ciplReference || "",
      invoiceDate: res.parseResult.header.invoiceDate || "",
      ipNumber: res.parseResult.header.ipNumber || "",
      mawbMbl: res.parseResult.header.mawbMbl || "",
    });

    // Map extracted rows to form lines using multi-tier fuzzy matching engine
    const mapped = res.parseResult.rows.map((row) => {
      const matchRes = matchItemAgainstCatalog(
        {
          itemCode: row.itemCode,
          customerItemCode: row.customerItemCode,
          description: row.description,
        },
        itemOptions
      );

      const best = matchRes.bestMatch;
      const matchedItem = best?.item;
      // A fuzzy or description match is a suggestion, never an automatic
      // identity — the same rule DraImportReview applies, now shared so the
      // two review surfaces cannot drift apart again.
      const autoPopulate = isAutomaticIdentity(matchRes);

      // A carton UOM means the document's quantity column counts cartons.
      // Where the document gave only a carton count, that is the quantity.
      const cartonUom = isCartonUom(row.uom);
      const quantityUnit: QuantityUnit =
        cartonUom || (row.expectedQty === undefined && row.packageCount !== undefined) ? "boxes" : "units";
      const documentQuantity = row.expectedQty ?? row.packageCount;

      // The enrolled pack size is authoritative once an item is known; the
      // document's own SPQ only fills the gap for an unresolved row.
      const spq = autoPopulate && matchedItem ? matchedItem.spq : row.spq;
      const documentConflict =
        row.spq !== undefined && matchedItem && autoPopulate && row.spq !== matchedItem.spq
          ? `Document SPQ ${row.spq} differs from the enrolled ${matchedItem.spq}.`
          : !cartonUom && row.expectedQty !== undefined && row.packageCount !== undefined && row.spq !== undefined
              && row.expectedQty !== row.packageCount * row.spq
            ? `Document quantity ${row.expectedQty} is not ${row.packageCount} × ${row.spq}.`
            : null;

      return {
        itemId: autoPopulate && matchedItem ? matchedItem.id : "",
        itemCodeDisplay: row.itemCode || (matchedItem ? matchedItem.code : ""),
        customerItemCode: row.customerItemCode || (matchedItem ? matchedItem.customerItemCode ?? "" : ""),
        description: row.description || (matchedItem ? matchedItem.name : ""),
        lotNumber: row.lotNumber || "",
        mfgDate: row.mfgDate || "",
        expiryDate: row.expiryDate || "",
        quantity: documentQuantity !== undefined ? String(documentQuantity) : "",
        quantityUnit,
        spq: spq !== undefined ? String(spq) : "",
        unitCbm: row.cbm ? String(row.cbm) : (matchedItem ? matchedItem.volumeCbm : "0.001"),
        uom: row.uom || (matchedItem ? matchedItem.uom : ""),
        remarks: row.remarks || "",
        disposition: row.disposition || "store",
        documentConflict,
        matchScore: best ? best.score : 0,
        matchReason: best ? best.matchReason : "No catalog match found",
        matchConfidence: matchRes.confidenceLevel,
        suggestedItems: matchRes.candidates.map((c) => ({
          id: c.item.id,
          code: c.item.code,
          name: c.item.name ?? "",
          score: c.score,
          reason: c.matchReason,
        })),
      };
    });

    setEditedRows(mapped);
  }

  function handleRowChange(index: number, field: string, value: string) {
    setEditedRows((prev) => {
      const copy = [...prev];
      if (field === "itemId") {
        const item = itemOptions.find((i) => i.id === value);
        copy[index] = {
          ...copy[index],
          itemId: value,
          itemCodeDisplay: item ? item.code : copy[index].itemCodeDisplay,
          description: item ? item.name : copy[index].description,
          customerItemCode: copy[index].customerItemCode || (item ? item.customerItemCode ?? "" : ""),
          unitCbm: item ? item.volumeCbm : copy[index].unitCbm,
          uom: copy[index].uom || (item ? item.uom : ""),
          // The enrolled pack size is authoritative — selecting an item adopts
          // it, so a boxes quantity resolves against the SPQ receiving will use.
          spq: item ? String(item.spq) : copy[index].spq,
          matchConfidence: value ? "high" : "none",
          matchScore: value ? 100 : 0,
          matchReason: value ? "Manually selected by operator" : "Unmapped",
        };
      } else {
        copy[index] = { ...copy[index], [field]: value };
      }
      return copy;
    });
  }

  const mappedRows = editedRows.filter((r) => Boolean(r.itemId));
  const unresolvedRows = mappedRows.filter((r) => resolveQuantity(r).totalUnits === undefined);
  const canApply = mappedRows.length > 0 && unresolvedRows.length === 0;

  function handleApply() {
    if (!parseResult || !canApply) return;
    onApply(
      {
        ...parseResult.header,
        ciplReference: editedHeader.ciplReference || parseResult.header.ciplReference,
        invoiceDate: editedHeader.invoiceDate || parseResult.header.invoiceDate,
        ipNumber: editedHeader.ipNumber || parseResult.header.ipNumber,
        mawbMbl: editedHeader.mawbMbl || parseResult.header.mawbMbl,
      },
      editedRows.map((r) => {
        const { totalUnits, cartons } = resolveQuantity(r);
        return {
          itemId: r.itemId,
          customerItemCode: r.customerItemCode,
          description: r.description,
          lotNumber: r.lotNumber,
          mfgDate: r.mfgDate,
          expiryDate: r.expiryDate,
          expectedQty: totalUnits !== undefined ? String(totalUnits) : "",
          packageCount: cartons !== undefined ? String(cartons) : undefined,
          unitCbm: r.unitCbm,
          uom: r.uom,
          remarks: r.remarks,
          disposition: r.disposition,
        };
      }),
      ciplFilePath,
    );
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-xl bg-surface-white shadow-elevation-3">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-outline-variant/30 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-title-md font-bold text-on-surface">Import CIPL Document</h2>
              <p className="font-body text-body-xs text-text-grey">Upload Excel (.xlsx, .xls, .csv) or PDF (.pdf) Commercial Invoice & Packing List</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-text-grey hover:bg-surface-variant">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!parseResult ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-outline-variant p-8 text-center bg-surface-variant/20">
              <Upload className="mb-4 h-12 w-12 text-brand-navy/60" />
              <h3 className="font-heading text-title-sm font-semibold text-on-surface">Choose CIPL File to Upload</h3>
              <p className="mt-1 font-body text-body-xs text-text-grey">Supports Excel (.xlsx, .xls, .csv) and PDF documents up to 10MB</p>
              
              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand-navy px-5 py-2.5 font-label text-label-md text-surface-white hover:opacity-90 transition-opacity">
                {loading ? "Parsing Document..." : "Select File"}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileSelect(f);
                  }}
                  disabled={loading}
                />
              </label>

              {error && (
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-status-alert/10 p-3 text-status-alert font-body text-body-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Header metadata summary & edit cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-brand-navy/10 bg-brand-navy/5 p-4">
                <div>
                  <label className="block font-label text-[10px] uppercase font-bold text-text-grey">Detected CIPL Ref:</label>
                  <input
                    type="text"
                    value={editedHeader.ciplReference}
                    onChange={(e) => setEditedHeader((prev) => ({ ...prev, ciplReference: e.target.value }))}
                    placeholder="Invoice #"
                    className="mt-1 w-full rounded border border-outline-variant/40 bg-surface-white px-2.5 py-1 font-mono text-body-xs font-bold text-brand-navy"
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase font-bold text-text-grey">Invoice Date:</label>
                  <input
                    type="text"
                    value={editedHeader.invoiceDate}
                    onChange={(e) => setEditedHeader((prev) => ({ ...prev, invoiceDate: e.target.value }))}
                    placeholder="YYYY-MM-DD"
                    className="mt-1 w-full rounded border border-outline-variant/40 bg-surface-white px-2.5 py-1 font-mono text-body-xs text-on-surface"
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase font-bold text-text-grey">Import Permit (IP #):</label>
                  <input
                    type="text"
                    value={editedHeader.ipNumber}
                    onChange={(e) => setEditedHeader((prev) => ({ ...prev, ipNumber: e.target.value }))}
                    placeholder="IP Number"
                    className="mt-1 w-full rounded border border-outline-variant/40 bg-surface-white px-2.5 py-1 font-mono text-body-xs text-on-surface"
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase font-bold text-text-grey">MAWB / MBL #:</label>
                  <input
                    type="text"
                    value={editedHeader.mawbMbl}
                    onChange={(e) => setEditedHeader((prev) => ({ ...prev, mawbMbl: e.target.value }))}
                    placeholder="Waybill / BL #"
                    className="mt-1 w-full rounded border border-outline-variant/40 bg-surface-white px-2.5 py-1 font-mono text-body-xs text-on-surface"
                  />
                </div>
              </div>

              {parseResult.warnings.length > 0 && (
                <div className="rounded-lg bg-amber-500/10 p-3 border border-amber-500/20 text-amber-800 font-body text-body-xs">
                  {parseResult.warnings.map((w, idx) => (
                    <p key={idx}>• {w}</p>
                  ))}
                </div>
              )}

              {unresolvedRows.length > 0 && (
                <div role="status" className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 font-body text-body-xs text-amber-800">
                  {unresolvedRows.length} mapped line(s) have no resolved quantity yet. Set the quantity, how it is counted, and the units per carton on each, then apply the lines.
                </div>
              )}

              {/* Table preview */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-heading text-title-xs font-semibold text-on-surface">Extracted Line Items ({editedRows.length})</h4>
                  <span className="text-[11px] text-text-grey font-mono">Review and confirm item code mappings</span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-outline-variant/40 max-h-[50vh]">
                  <table className="w-full text-left border-collapse text-body-xs min-w-[900px]">
                    <thead className="sticky top-0 bg-surface-variant/80 backdrop-blur-sm z-10">
                      <tr className="border-b border-outline-variant/40 font-label text-label-xs text-text-grey">
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 min-w-[200px]">Item Code (Master Data)</th>
                        <th className="p-2.5 min-w-[120px]">Cust Part #</th>
                        <th className="p-2.5 min-w-[180px]">Item Description</th>
                        <th className="p-2.5 min-w-[110px]">Shipping Lot</th>
                        <th className="p-2.5 min-w-[100px]">MFD</th>
                        <th className="p-2.5 min-w-[80px]">Unit CBM</th>
                        <th className="p-2.5 min-w-[85px] text-right">Qty on Doc</th>
                        <th className="p-2.5 min-w-[90px]">Counted In</th>
                        <th className="p-2.5 min-w-[70px] text-right">SPQ</th>
                        <th className="p-2.5 min-w-[130px] text-right">Resolves To</th>
                        <th className="p-2.5 min-w-[65px]">UOM</th>
                        <th className="p-2.5 min-w-[90px]">Disposition</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {editedRows.map((row, idx) => {
                        const isMapped = Boolean(row.itemId);

                        return (
                          <tr key={idx} className={isMapped ? "bg-surface-white hover:bg-slate-50" : "bg-amber-500/5 hover:bg-amber-500/10"}>
                            <td className="p-2.5 whitespace-nowrap">
                              {row.matchConfidence === "high" && isMapped ? (
                                <div className="flex flex-col">
                                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium text-[11px]">
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    {row.matchScore === 100 ? "Exact" : "Auto-Matched"} ({row.matchScore}%)
                                  </span>
                                  <span className="text-[10px] text-text-grey truncate max-w-[150px]" title={row.matchReason}>
                                    {row.matchReason}
                                  </span>
                                </div>
                              ) : row.matchConfidence === "medium" && isMapped ? (
                                <div className="flex flex-col">
                                  <span className="inline-flex items-center gap-1 text-amber-600 font-medium text-[11px]">
                                    <Sparkles className="h-3.5 w-3.5 shrink-0" /> Suggested ({row.matchScore}%)
                                  </span>
                                  <span className="text-[10px] text-amber-700/80 truncate max-w-[150px]" title={row.matchReason}>
                                    {row.matchReason}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex flex-col">
                                  <span className="inline-flex items-center gap-1 text-rose-500 font-medium text-[11px]">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Unmapped
                                  </span>
                                  {row.suggestedItems.length > 0 && (
                                    <span className="text-[10px] text-text-grey">
                                      {row.suggestedItems.length} candidate(s)
                                    </span>
                                  )}
                                </div>
                              )}
                              {row.documentConflict && (
                                <p className="mt-1 max-w-[170px] whitespace-normal font-body text-[10px] text-amber-700">
                                  {row.documentConflict} Check the quantity before applying.
                                </p>
                              )}
                            </td>
                            <td className="p-2.5">
                              <select
                                value={row.itemId}
                                onChange={(e) => handleRowChange(idx, "itemId", e.target.value)}
                                aria-label={`Master item for row ${idx + 1}`}
                                className={`w-full rounded border px-2 py-1 font-body text-body-xs ${
                                  !isMapped
                                    ? "border-amber-400 bg-amber-50/50 text-amber-900 font-semibold"
                                    : "border-outline-variant/50 bg-surface-white text-on-surface"
                                }`}
                              >
                                <option value="">-- Select Master Item ({row.itemCodeDisplay || "Extracted"}) --</option>
                                {row.suggestedItems.length > 0 && (
                                  <optgroup label="Suggested Matches">
                                    {row.suggestedItems.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        ★ {s.code} - {s.name} ({s.score}% - {s.reason})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                <optgroup label="All Master Items">
                                  {itemOptions.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.code} - {opt.name}
                                    </option>
                                  ))}
                                </optgroup>
                              </select>
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.customerItemCode}
                                onChange={(e) => handleRowChange(idx, "customerItemCode", e.target.value)}
                                placeholder="Cust P/N"
                                className="w-full rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px]"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.description}
                                onChange={(e) => handleRowChange(idx, "description", e.target.value)}
                                placeholder="Description"
                                className="w-full rounded border border-outline-variant/50 px-2 py-1 text-[11px]"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.lotNumber}
                                onChange={(e) => handleRowChange(idx, "lotNumber", e.target.value)}
                                placeholder="Lot #"
                                className="w-full rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px]"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.mfgDate}
                                onChange={(e) => handleRowChange(idx, "mfgDate", e.target.value)}
                                placeholder="YYYY-MM-DD"
                                className="w-full rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px]"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.unitCbm}
                                onChange={(e) => handleRowChange(idx, "unitCbm", e.target.value)}
                                placeholder="CBM"
                                className="w-full rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px]"
                              />
                            </td>
                            <td className="p-2.5 text-right">
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={row.quantity}
                                onChange={(e) => handleRowChange(idx, "quantity", e.target.value)}
                                aria-label={`Quantity on document for row ${idx + 1}`}
                                className="w-20 rounded border border-outline-variant/50 px-2 py-1 font-mono text-body-xs text-right"
                              />
                            </td>
                            <td className="p-2.5">
                              <select
                                value={row.quantityUnit}
                                onChange={(e) => handleRowChange(idx, "quantityUnit", e.target.value)}
                                aria-label={`Quantity unit for row ${idx + 1}`}
                                className="w-full rounded border border-outline-variant/50 bg-surface-white px-2 py-1 text-[11px]"
                              >
                                <option value="units">Base units</option>
                                <option value="boxes">Cartons</option>
                              </select>
                            </td>
                            <td className="p-2.5 text-right">
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={row.spq}
                                onChange={(e) => handleRowChange(idx, "spq", e.target.value)}
                                aria-label={`Units per carton for row ${idx + 1}`}
                                className="w-16 rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px] text-right"
                              />
                            </td>
                            <td className="p-2.5 text-right">
                              {(() => {
                                const { totalUnits, cartons } = resolveQuantity(row);
                                if (totalUnits === undefined) {
                                  return (
                                    <span className="font-body text-[11px] text-amber-700">
                                      {row.quantityUnit === "boxes"
                                        ? "Enter a carton quantity and SPQ"
                                        : "Enter a whole base-unit quantity"}
                                    </span>
                                  );
                                }
                                return (
                                  <div className="flex flex-col items-end">
                                    <span className="font-mono text-body-xs font-semibold text-on-surface">
                                      {totalUnits.toLocaleString()} units
                                    </span>
                                    <span className="font-mono text-[10px] text-text-grey">
                                      {cartons !== undefined ? `${cartons.toLocaleString()} cartons` : "Not a whole carton count"}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={row.uom}
                                onChange={(e) => handleRowChange(idx, "uom", e.target.value)}
                                className="w-14 rounded border border-outline-variant/50 px-2 py-1 font-mono text-[11px] uppercase"
                              />
                            </td>
                            <td className="p-2.5">
                              <select
                                value={row.disposition}
                                onChange={(e) => handleRowChange(idx, "disposition", e.target.value)}
                                aria-label={`Disposition for row ${idx + 1}`}
                                className="rounded border border-outline-variant/50 px-2 py-1 text-[11px]"
                              >
                                <option value="store">Store</option>
                                <option value="inspect">Inspect</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {parseResult && (
          <div className="flex items-center justify-between border-t border-outline-variant/30 px-6 py-4 bg-surface-variant/10">
            <button
              onClick={() => {
                setParseResult(null);
                setCiplFilePath(null);
              }}
              className="rounded-lg px-4 py-2 font-label text-label-sm text-text-grey hover:bg-surface-variant"
            >
              Upload Different File
            </button>
            <div className="flex items-center gap-3">
              <button onClick={onClose} className="rounded-lg px-4 py-2 font-label text-label-sm text-text-grey hover:bg-surface-variant">
                Cancel
              </button>
              <button
                onClick={handleApply}
                disabled={!canApply}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-navy px-5 py-2 font-label text-label-sm text-surface-white hover:opacity-90 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Apply Lines to WRR Form
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
