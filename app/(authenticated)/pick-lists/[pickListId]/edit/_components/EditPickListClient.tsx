"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, RefreshCw, ShieldCheck } from "@/components/ui/icons";
import { PageBreadcrumb } from "@/components/global/PageBreadcrumb";
import { deletePickList, updateQueuedPickListLineItems } from "../../../_actions";

export type EditablePickListItem = {
  id: string;
  itemId: string;
  itemCode: string;
  customerItemCode: string | null;
  itemDescription: string | null;
  lotNumber: string;
  manufactureDate: string | null;
  expiryDate: string | null;
  locationLabel: string;
  qty: number;
  spq: number;
  numberOfBoxes: number;
};

type ItemGroup = { id: string; customerItemCode: string | null; itemCode: string; description: string | null; rows: EditablePickListItem[]; cartons: number; spq: number };

export function EditPickListClient({ pickListId, pickListNumber, status, approved, paused, updatedAt, error, result, initialItems }: {
  pickListId: string; pickListNumber: string; status: string; approved: boolean; paused: boolean; updatedAt: string;
  error?: string; result?: string; initialItems: EditablePickListItem[];
}) {
  const groups = useMemo(() => {
    const grouped = new Map<string, ItemGroup>();
    for (const row of initialItems) {
      const id = `${row.itemId}|${row.customerItemCode ?? ""}`;
      const group = grouped.get(id) ?? { id, customerItemCode: row.customerItemCode, itemCode: row.itemCode,
        description: row.itemDescription, rows: [], cartons: 0, spq: row.spq };
      group.rows.push(row);
      group.cartons += row.numberOfBoxes;
      grouped.set(id, group);
    }
    return [...grouped.values()];
  }, [initialItems]);
  const [cartons, setCartons] = useState<Record<string, number>>(() => Object.fromEntries(groups.map((group) => [group.id, group.cartons])));
  const totalCartons = Object.values(cartons).reduce((sum, value) => sum + (Number.isSafeInteger(value) ? value : 0), 0);
  const totalUnits = groups.reduce((sum, group) => sum + (cartons[group.id] ?? group.cartons) * group.spq, 0);
  const updates = initialItems.map((row) => {
    const group = groups.find((candidate) => candidate.rows.some((line) => line.id === row.id))!;
    const first = group.rows[0]?.id === row.id;
    const nextCartons = first ? cartons[group.id] ?? group.cartons : 0;
    return { lineId: row.id, qty: nextCartons * row.spq, spq: row.spq, numberOfBoxes: nextCartons };
  });
  const canEdit = status === "allocated" && !approved && !paused;
  const canCancel = status === "allocated" && !approved;
  const errorText: Record<string, string> = {
    stale_pick_list: "This pick list changed after you opened it. Reload the latest quantities before editing again.",
    pick_list_not_editable: "This pick list is approved or has moved to another stage, so its allocation cannot be revised here.",
    pick_list_paused: "Resume the pick list before revising its allocation. Reservations are still held.",
    commitment_not_active: "The stock reservation is no longer active. Create a replacement pick list after reviewing current stock.",
    unable_to_reserve_stock: "The requested cartons are no longer available under the FIFO/FEFO plan. Refresh the list and review a replacement draft.",
    pallet_traceability_incomplete: "The available pallets cannot cover this quantity with the required item and lot traceability. Reduce the demand or create a replacement draft.",
    expiry_acknowledgement_required: "The revised FIFO/FEFO plan includes stock that needs an expiry acknowledgement. Create a replacement draft to review it.",
    physical_pick_requires_replacement: "Picking has already started. This allocation must be resolved through the approved exception workflow.",
    manifest_already_started: "An outbound pallet manifest already exists. The pick list cannot be edited after pallet building starts.",
    cancel_pick_list_instead: "At least one item must remain. Use Cancel pick list to remove all demand and release the reservation.",
    pick_list_lines_changed: "The pick-list lines changed. Reload the page and try again.",
    quantity_must_match_cartons: "Enter a whole number of cartons for this item.",
    inconsistent_item_snapshot: "These lines have inconsistent item or price snapshots. Create a replacement draft for this change.",
    commitment_mismatch: "The reservation ledger no longer matches the pick-list lines. Refresh and create a replacement draft.",
    document_number_unavailable: "The revision could not be saved because a document number is unavailable. No changes were committed; try again.",
    document_generation_unavailable: "The revised document record could not be created. No changes were committed; try again.",
  };
  return <main className="mx-auto min-h-screen max-w-5xl px-4 py-6 sm:px-6">
    <header className="border-b border-outline-variant pb-5">
      <PageBreadcrumb backHref={`/pick-lists/${pickListId}/pick`} backLabel="Pick List Review" currentLabel={pickListNumber} monoCurrent className="mb-3" />
      <div className="flex flex-wrap items-center gap-3"><h1 className="font-heading text-headline-md font-extrabold text-on-surface">Revise pick list</h1><span className="font-mono text-mono-md font-bold text-brand-navy">{pickListNumber}</span><span className="rounded-full bg-status-pending/15 px-3 py-1 text-sm font-bold uppercase">{approved ? "Approved" : status}</span></div>
      <p className="mt-2 max-w-3xl text-base text-text-grey">Before approval and picking begin, revise carton demand. The server recalculates FIFO/FEFO lots, locations, reservations, and source pallets together.</p>
    </header>
    {result === "updated" && <p role="status" aria-live="polite" className="mt-4 rounded-xl border border-emerald-700 bg-emerald-50 p-4 text-base font-semibold text-emerald-950">Pick list revised. The updated FIFO/FEFO allocation is ready for review.</p>}
    {error && <p role="alert" className="mt-4 rounded-xl border border-red-700 bg-red-50 p-4 text-base text-red-950">{errorText[error] ?? "The pick list could not be revised. Refresh the page and review the current stock allocation."}</p>}
    {!canEdit && <section role="status" className="mt-5 rounded-xl border border-amber-700 bg-amber-50 p-4 text-base text-amber-950"><h2 className="font-bold">Editing is unavailable at this stage</h2><p className="mt-1">Approved, paused, or physically picked work stays locked. Resume a paused list or use the available exception workflow.</p>{paused && <Link href={`/pick-lists/${pickListId}/pick-work`} className="mt-3 inline-flex min-h-12 items-center rounded-lg bg-brand-navy px-4 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue">Resume picking</Link>}</section>}
    <section className="mt-5 rounded-2xl border border-outline-variant bg-surface-white p-4 sm:p-6" aria-labelledby="demand-heading">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 id="demand-heading" className="text-xl font-bold text-heading">Demand by customer part number</h2><p className="mt-1 text-base text-text-grey">Item code remains beside the customer part number. Lot and location assignments are recalculated when saved.</p></div><p className="text-base font-semibold" aria-live="polite">{totalCartons} cartons · {totalUnits.toLocaleString()} units</p></div>
      {canEdit ? <form action={updateQueuedPickListLineItems} className="mt-5 space-y-4">
        <input type="hidden" name="pickListId" value={pickListId}/><input type="hidden" name="expectedUpdatedAt" value={updatedAt}/><input type="hidden" name="lineItemsPayload" value={JSON.stringify(updates)}/>
        {groups.map((group) => <fieldset key={group.id} className="rounded-xl border border-outline-variant p-4"><legend className="sr-only">Demand for {group.customerItemCode || group.itemCode}</legend>
          <div className="grid gap-3 sm:grid-cols-2"><div><p className="text-sm font-bold uppercase tracking-wide text-text-secondary">Customer part number</p><p className="mt-1 break-words font-mono text-xl font-bold text-heading">{group.customerItemCode || "Not mapped"}</p></div><div><p className="text-sm font-bold uppercase tracking-wide text-text-secondary">Item code</p><p className="mt-1 break-words font-mono text-xl font-bold text-heading">{group.itemCode}</p></div></div>
          <p className="mt-2 text-base">{group.description || "No item description"}</p>
          <label className="mt-4 grid max-w-md gap-1 text-base font-semibold">Requested cartons <span className="text-sm font-normal text-text-grey">{group.spq} units per carton</span><input type="number" min="0" step="1" inputMode="numeric" value={cartons[group.id] ?? group.cartons} onChange={(event) => setCartons((current) => ({ ...current, [group.id]: event.target.value === "" ? 0 : Number(event.target.value) }))} className="min-h-14 rounded-lg border border-outline-variant px-3 text-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue" aria-label={`Requested cartons for customer part number ${group.customerItemCode || group.itemCode}`} /></label>
          <details className="mt-4 rounded-lg bg-surface-light-grey p-3"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Current FIFO/FEFO sources ({group.rows.length})</summary><ul className="mt-2 space-y-2">{group.rows.map((row) => <li key={row.id} className="border-t border-outline-variant pt-2 text-base">Lot {row.lotNumber} · {row.locationLabel} · {row.numberOfBoxes} cartons currently reserved</li>)}</ul></details>
        </fieldset>)}
        <div className="flex flex-col gap-3 sm:flex-row"><button disabled={!groups.length || totalCartons <= 0} className="min-h-16 flex-1 rounded-xl bg-brand-navy px-5 text-lg font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-60">Save revised allocation</button><Link href={`/pick-lists/${pickListId}/pick`} className="inline-flex min-h-14 items-center justify-center rounded-xl border border-outline-variant px-5 text-base font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue">Cancel edits</Link></div>
      </form> : <div className="mt-5 space-y-3">{groups.map((group) => <article key={group.id} className="rounded-xl border border-outline-variant p-4"><p className="font-mono text-xl font-bold">{group.customerItemCode || "Not mapped"} · {group.itemCode}</p><p className="mt-1 text-base">{group.description}</p><p className="mt-2 text-base font-semibold">{group.cartons} cartons · {group.cartons * group.spq} units</p></article>)}</div>}
    </section>
    <section className="mt-5 rounded-xl border border-outline-variant p-4"><div className="flex items-start gap-3"><ShieldCheck className="mt-1 size-6 shrink-0 text-brand-navy" aria-hidden="true"/><div><h2 className="text-lg font-bold">Reservation and audit history</h2><p className="mt-1 text-base text-text-grey">Saving recalculates stock and Pallet ID allocations in one transaction. Previous allocation rows remain linked to the pick list as audit history.</p></div></div><Link href={`/pick-lists/${pickListId}/print`} target="_blank" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-lg border border-outline-variant px-4 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue"><FileText size={16} aria-hidden="true"/>View PDF</Link></section>
    {canCancel && <form action={deletePickList} className="mt-5 rounded-xl border border-red-700/50 bg-red-50 p-4"><input type="hidden" name="pickListId" value={pickListId}/><h2 className="text-lg font-bold text-red-950">Cancel this pick list</h2><p className="mt-1 text-base text-red-950">Cancellation releases all active reservations and keeps the cancelled record for audit. A reason is required.</p><label className="mt-3 grid gap-1 text-base font-semibold text-red-950">Cancellation reason<input name="reason" required maxLength={1000} className="min-h-14 rounded-lg border border-red-700 bg-white px-3 text-base text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue"/></label><button className="mt-3 min-h-14 rounded-lg border border-red-800 px-5 font-bold text-red-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue">Cancel pick list and release reservation</button></form>}
    <div className="mt-5 flex flex-wrap gap-3"><Link href="/inventory?tab=pick-lists" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-brand-navy px-4 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue"><RefreshCw size={16} aria-hidden="true"/>Pick list queue</Link></div>
  </main>;
}
