"use client";

import { useMemo, useState } from "react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

type Allocation = { id: string; pickListItemId: string; itemId: string; lotId: string; locationId: string; palletId: string; locationLabel: string; lotNumber: string; itemCode: string; cartonsReserved: number; cartonsPicked: number; cartonsReleased: number; cartonsDamaged: number; cartonsRecountedAvailable: number; quantityDamaged: number; inspectionCaseId: string | null; damagedChildPalletId: string | null; damagedChildPalletCode: string | null; pickCondition: "good" | "missing" | "damaged"; recoveryAppliedAt: Date | null; recoveryApprovalRequestId: string | null; spq: number; status: string };
type InspectionLocation = { id: string; label: string };
type Item = { id: string; itemId: string; customerItemCode?: string | null; itemCode: string; itemDescription?: string | null; lotNumber: string; locationLabel: string; qty: number; spq: number; numberOfBoxes: number };
type Rack = { rack: string; x: number; y: number; width: number; height: number };
type MapLocation = { id: string | null; label: string; x: number; y: number };
type RouteStop = { id: string; label: string; x: number | null; y: number | null; allocations: Allocation[] };
type DemandGroup = { id: string; customerItemCode: string | null; itemCode: string; description: string | null; rows: Item[]; allocations: Allocation[] };
type RecoveryCandidate = { id: string; itemId: string; palletCode: string; lotNumber: string; locationLabel: string | null; cartonsAvailable: number; availableUnits: number; spq: number; expiryDate: string | Date | null; isPerishable: boolean };
type RecoveryRequest = { id: string; status: string; requestNumber: string };

function suggestedStops(allocations: Allocation[], locations: MapLocation[]): RouteStop[] {
  const byLocation = new Map<string, RouteStop>();
  for (const allocation of allocations) {
    const stop = byLocation.get(allocation.locationId) ?? { id: allocation.locationId, label: allocation.locationLabel, x: null, y: null, allocations: [] };
    stop.allocations.push(allocation);
    byLocation.set(allocation.locationId, stop);
  }
  const byId = new Map(locations.filter((location) => location.id).map((location) => [location.id!, location]));
  const byLabel = new Map(locations.map((location) => [location.label.trim().toLowerCase(), location]));
  const stops = [...byLocation.values()].map((stop) => {
    const point = byId.get(stop.id) ?? byLabel.get(stop.label.trim().toLowerCase());
    return { ...stop, x: point?.x ?? null, y: point?.y ?? null };
  });
  const mapped = stops.filter((stop): stop is RouteStop & { x: number; y: number } => stop.x !== null && stop.y !== null);
  const unmapped = stops.filter((stop) => stop.x === null || stop.y === null).sort((a, b) => a.label.localeCompare(b.label));
  if (mapped.length < 2) return [...mapped.sort((a, b) => a.label.localeCompare(b.label)), ...unmapped];

  // Nearest-neighbour order by Manhattan distance on the saved warehouse map.
  // The sequence is advisory: the map stores rack positions, not walkable aisles.
  const remaining = [...mapped];
  remaining.sort((a, b) => (a.y + a.x) - (b.y + b.x) || a.label.localeCompare(b.label));
  const ordered: typeof mapped = [remaining.shift()!];
  while (remaining.length) {
    const current = ordered[ordered.length - 1];
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    remaining.forEach((candidate, index) => {
      const distance = Math.abs(candidate.x - current.x) + Math.abs(candidate.y - current.y);
      if (distance < bestDistance || (distance === bestDistance && candidate.label < remaining[bestIndex].label)) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    ordered.push(remaining.splice(bestIndex, 1)[0]);
  }
  return [...ordered, ...unmapped];
}

export function PalletPickWorkspace({ items, allocations, inspectionLocations, racks, mapLocations, mapAvailable, recoveryCandidates, recoveryRequests, paused, pauseReason, recordPick, startRecount, requestAlternate, applyAlternate, pause, resume, resultMessage, errorMessage }: {
  items: Item[]; allocations: Allocation[]; inspectionLocations: InspectionLocation[]; racks: Rack[]; mapLocations: MapLocation[]; mapAvailable: boolean; recoveryCandidates: RecoveryCandidate[]; recoveryRequests: RecoveryRequest[]; paused: boolean; pauseReason?: string | null;
  recordPick: (formData: FormData) => void; startRecount: (formData: FormData) => void; requestAlternate: (formData: FormData) => void; applyAlternate: (formData: FormData) => void; pause: (formData: FormData) => void; resume: () => void; resultMessage?: string | null; errorMessage?: string | null;
}) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [damagedCounts, setDamagedCounts] = useState<Record<string, number>>({});
  const stops = useMemo(() => suggestedStops(allocations, mapLocations), [allocations, mapLocations]);
  const demandGroups = useMemo(() => {
    const groups = new Map<string, DemandGroup>();
    for (const item of items) {
      const key = `${item.itemId}|${item.customerItemCode ?? ""}|${item.itemCode}`;
      const group = groups.get(key) ?? { id: key, customerItemCode: item.customerItemCode ?? null, itemCode: item.itemCode, description: item.itemDescription ?? null, rows: [], allocations: [] };
      group.rows.push(item);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      const itemIds = new Set(group.rows.map((row) => row.id));
      group.allocations = allocations.filter((allocation) => itemIds.has(allocation.pickListItemId));
    }
    return [...groups.values()];
  }, [items, allocations]);
  const visitedStops = stops.filter((stop) => stop.allocations.length > 0 && stop.allocations.every((allocation) => allocation.status === "picked")).length;
  const mappedStops = stops.filter((stop) => stop.x !== null && stop.y !== null);
  const routePoints = mappedStops.map((stop) => `${stop.x},${stop.y}`).join(" ");
  const viewWidth = Math.max(1240, ...racks.map((rack) => rack.x + rack.width + 24));
  const viewHeight = Math.max(820, ...racks.map((rack) => rack.y + rack.height + 24));

  return <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6" data-surface="floor">
    <header className="mb-6 border-b border-outline-variant pb-4">
      <p className="text-base font-bold uppercase tracking-wide text-text-secondary">Pick checklist · step 2 of 5</p>
      <h1 className="mt-1 text-3xl font-bold text-heading">Gather reserved cartons</h1>
      <p className="mt-2 text-base text-on-surface">Follow the FIFO allocations. Record the cartons taken at each listed lot and location. Visit stops in any order; QR scanning happens at dispatch.</p>
    </header>

    {resultMessage && <p role="status" aria-live="polite" className="mb-4 rounded-xl border border-emerald-700 bg-emerald-50 p-4 text-base font-semibold text-emerald-950">{resultMessage}</p>}
    {errorMessage && <p role="alert" className="mb-4 rounded-xl border border-red-700 bg-red-50 p-4 text-base text-red-950">{errorMessage}</p>}

    <section className="mb-6 rounded-2xl border border-outline-variant bg-surface-white p-4 sm:p-6" aria-labelledby="route-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 id="route-heading" className="text-xl font-bold text-heading">Suggested location route</h2><p className="mt-1 text-base text-text-grey">An advisory order based on mapped location positions. Complete stops in any order.</p></div>
        <p className="text-base font-semibold" aria-live="polite">{visitedStops} of {stops.length} locations recorded</p>
      </div>
      {!mapAvailable && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-base text-amber-950" role="status">The warehouse map is unavailable. The location checklist is still ready in location order.</p>}
      {mapAvailable && mappedStops.length > 0 && <div className="mt-4 overflow-hidden rounded-xl border border-outline-variant bg-surface-light-grey">
        <svg viewBox={`0 0 ${viewWidth} ${viewHeight}`} role="img" aria-label="Warehouse map showing the suggested stop order. The numbered checklist below names each location." className="block h-auto max-h-[24rem] w-full">
          {racks.map((rack) => <g key={rack.rack}><rect x={rack.x} y={rack.y} width={rack.width} height={rack.height} rx="4" fill="#fff" stroke="#64748B" strokeWidth="3"/><text x={rack.x + rack.width / 2} y={rack.y - 8} textAnchor="middle" fill="#33414F" fontSize="20" fontWeight="700">{rack.rack}</text></g>)}
          {routePoints && <polyline points={routePoints} fill="none" stroke="#0A2FAE" strokeWidth="8" strokeDasharray="14 10" strokeLinejoin="round" strokeLinecap="round" opacity="0.85"/>}
          {mappedStops.map((stop, index) => {
            const complete = stop.allocations.every((allocation) => allocation.status === "picked");
            return <g key={stop.id}><circle cx={stop.x!} cy={stop.y!} r="22" fill={complete ? "#047857" : "#0A2FAE"} stroke="#fff" strokeWidth="5"/><text x={stop.x!} y={stop.y! + 7} textAnchor="middle" fill="#fff" fontSize="20" fontWeight="700">{index + 1}</text></g>;
          })}
        </svg>
      </div>}
      <ol className="mt-4 grid gap-2 sm:grid-cols-2">
        {stops.map((stop, index) => {
          const complete = stop.allocations.every((allocation) => allocation.status === "picked");
          const hasException = stop.allocations.some((allocation) => allocation.status === "short");
          const firstAllocation = stop.allocations[0];
          return <li key={stop.id}>
            <a href={`#source-${firstAllocation?.id}`} className="flex min-h-14 items-center gap-3 rounded-lg border border-outline-variant px-3 py-2 text-on-surface hover:bg-surface-light-grey focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-navy font-bold text-white">{index + 1}</span>
              <span className="min-w-0 flex-1"><strong className="block truncate">{stop.label}</strong><span className="text-base">{stop.allocations.length} reserved source {stop.allocations.length === 1 ? "row" : "rows"}</span></span>
              <span className="shrink-0 text-base font-semibold">{complete ? "Recorded" : hasException ? "Review needed" : "Open"}</span>
            </a>
          </li>;
        })}
      </ol>
      {mapAvailable && stops.some((stop) => stop.x === null || stop.y === null) && <p className="mt-3 text-base text-text-grey">Some locations are not placed on the map; they remain in the checklist and can be completed in any order.</p>}
    </section>

    {paused && <section className="mb-5 rounded-xl border-2 border-amber-700 bg-amber-50 p-4" role="status"><h2 className="text-lg font-bold">Pick list paused</h2><p className="mt-1">{pauseReason || "Reservations remain held while this list is paused."}</p><form action={resume} className="mt-3"><button className="min-h-14 rounded-lg bg-brand-navy px-5 font-bold text-white focus-visible:outline focus-visible:outline-2">Resume picking</button></form></section>}

    {!paused && <div className="space-y-5">{demandGroups.map((group) => {
      const totalCartons = group.rows.reduce((sum, row) => sum + Number(row.numberOfBoxes), 0);
      const totalUnits = group.rows.reduce((sum, row) => sum + Number(row.qty), 0);
      return <section key={group.id} className="rounded-2xl border border-outline-variant bg-surface-white p-4 shadow-sm sm:p-6" aria-labelledby={`item-${group.id}`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><p className="text-base font-bold uppercase tracking-wide text-text-secondary">Customer part number</p><h2 id={`item-${group.id}`} className="mt-1 break-words font-mono text-xl font-bold text-heading">{group.customerItemCode || "Not mapped"}</h2></div>
          <div><p className="text-base font-bold uppercase tracking-wide text-text-secondary">Item code</p><p className="mt-1 break-words font-mono text-xl font-bold text-heading">{group.itemCode}</p></div>
        </div>
        <p className="mt-2 text-base text-on-surface">{group.description || "No item description"}</p>
        <p className="mt-1 text-base text-text-grey">Demand: {totalCartons} cartons · {totalUnits} units</p>
        <div className="mt-4 space-y-4">{group.rows.map((row, rowIndex) => {
          const rowAllocations = group.allocations.filter((allocation) => allocation.pickListItemId === row.id);
          return <section key={row.id} className="rounded-xl border border-outline-variant p-4" aria-label={`FIFO source ${rowIndex + 1}: Lot ${row.lotNumber}, Location ${row.locationLabel}`}>
          <p className="text-base font-semibold"><span className="mr-2 text-text-secondary">FIFO {rowIndex + 1}</span>Lot {row.lotNumber} <span aria-hidden="true">→</span> Location {row.locationLabel}</p>
          <p className="mt-1 text-base text-text-grey">{row.numberOfBoxes} cartons · {row.qty} units planned from this lot and location</p>
          <div className="mt-3 space-y-3">{rowAllocations.map((allocation) => <article id={`source-${allocation.id}`} key={allocation.id} className="scroll-mt-4 rounded-lg bg-surface-light-grey p-3">
          <p className="text-base">Reserved source pallet <span className="font-mono font-bold">{allocation.palletId}</span></p>
          <p className="mt-1 text-base">Reserved {allocation.cartonsReserved} cartons · Recorded {allocation.cartonsPicked}</p>
          {allocation.status === "reserved" || (allocation.status === "short" && allocation.cartonsRecountedAvailable > 0) ? <form action={recordPick} className="mt-4 grid gap-3">
            <input type="hidden" name="allocationId" value={allocation.id}/>
            <label className="flex min-h-14 items-center gap-3 rounded-lg bg-surface-light-grey p-3 text-base"><input required type="checkbox" name="atListedLocationConfirmed" value="yes" className="size-5"/><span>I am at the listed location: <strong>{allocation.locationLabel}</strong></span></label>
            <label className="grid gap-1 text-base font-semibold">Good cartons picked<input required type="number" min="0" max={allocation.status === "short" ? allocation.cartonsRecountedAvailable : allocation.cartonsReserved - (damagedCounts[allocation.id] ?? 0)} step="1" inputMode="numeric" name="cartonsPicked" value={counts[allocation.id] ?? (allocation.status === "short" ? allocation.cartonsRecountedAvailable : allocation.cartonsReserved - allocation.cartonsPicked)} onChange={(event) => setCounts((current) => ({ ...current, [allocation.id]: Number(event.target.value) }))} className="min-h-14 rounded-lg border border-outline-variant px-3 text-base" /></label>
            {allocation.status === "reserved" && <label className="grid gap-1 text-base font-semibold">Damaged cartons<input required type="number" min="0" max={allocation.cartonsReserved - (counts[allocation.id] ?? allocation.cartonsReserved)} step="1" inputMode="numeric" name="cartonsDamaged" value={damagedCounts[allocation.id] ?? 0} onChange={(event) => setDamagedCounts((current) => ({ ...current, [allocation.id]: Number(event.target.value) }))} className="min-h-14 rounded-lg border border-outline-variant px-3 text-base" aria-describedby={`damage-help-${allocation.id}`} /></label>}
            {allocation.status === "reserved" && <p className="text-base font-semibold" aria-live="polite">{Math.max(0, allocation.cartonsReserved - (counts[allocation.id] ?? allocation.cartonsReserved) - (damagedCounts[allocation.id] ?? 0))} cartons not yet accounted for; a source recount will be required.</p>}
            <p id={`damage-help-${allocation.id}`} className="text-base text-text-grey">Count only good cartons as picked. Damaged cartons are transferred to an Inspection location under a linked child Pallet ID. Any remaining difference stays blocked for supervisor recount.</p>
            {allocation.status === "reserved" && (damagedCounts[allocation.id] ?? 0) > 0 && <>
              <label className="grid gap-1 text-base font-semibold">Inspection location<select required name="inspectionLocationId" defaultValue="" disabled={inspectionLocations.length === 0} className="min-h-14 rounded-lg border border-outline-variant bg-white px-3 text-base disabled:bg-surface-light-grey"><option value="">{inspectionLocations.length ? "Choose the physical inspection location" : "No active Inspection locations are configured"}</option>{inspectionLocations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></label>
              {inspectionLocations.length === 0 && <p className="text-base text-red-900" role="alert">Ask a supervisor to configure an active Inspection location before recording damaged cartons.</p>}
              <label className="grid gap-1 text-base font-semibold">Damage notes<textarea required name="notes" minLength={3} maxLength={500} rows={2} className="rounded-lg border border-outline-variant p-3 text-base" placeholder="Describe visible damage." /></label>
            </>}
            {allocation.status === "short" && <input type="hidden" name="cartonsDamaged" value="0"/>}
            <button disabled={paused || ((damagedCounts[allocation.id] ?? 0) > 0 && inspectionLocations.length === 0)} className="min-h-16 w-full rounded-xl bg-brand-navy px-5 text-lg font-bold text-white focus-visible:outline focus-visible:outline-2 disabled:opacity-60">{allocation.status === "short" ? "Record recounted cartons picked" : "Record picked quantity"}</button>
          </form> : <p className="mt-3 text-base font-semibold" role="status">{allocation.status === "picked" ? "Quantity recorded" : allocation.status === "short" ? `${allocation.cartonsPicked} cartons picked · ${allocation.cartonsReleased} cartons released. Alternate source approval is required before dispatch.` : `Needs review · ${allocation.status}`}</p>}
          {allocation.status === "short" && !paused && (() => {
            const missingCartons = allocation.cartonsReserved - allocation.cartonsPicked - allocation.cartonsReleased;
            const alternateCartons = allocation.cartonsReserved - allocation.cartonsPicked;
            if (allocation.cartonsDamaged > 0) {
              const sourceMissingCartons = missingCartons;
              return <div className="mt-3 rounded-lg border border-amber-700 bg-amber-50 p-3 text-base text-amber-950" role="status">
                <p>{allocation.cartonsDamaged} damaged cartons were moved to Inspection. {allocation.cartonsRecountedAvailable > 0 ? `${allocation.cartonsRecountedAvailable} cartons are confirmed at the source pallet and can be picked above.` : sourceMissingCartons > 0 ? `Recount the source pallet. Any cartons still physically present can be picked; only the confirmed missing quantity will be released.` : "The source count is resolved. Dispatch remains blocked until a supervisor completes the Inspection disposition."}</p>
                <div className="mt-2 space-y-1 font-mono text-sm">
                  {allocation.inspectionCaseId && <p>Inspection case: {allocation.inspectionCaseId}</p>}
                  {allocation.damagedChildPalletCode && <p>Inspection Pallet ID: {allocation.damagedChildPalletCode}</p>}
                </div>
                {sourceMissingCartons > 0 && allocation.cartonsRecountedAvailable === 0 && <form action={startRecount} className="mt-3"><input type="hidden" name="allocationId" value={allocation.id}/><button className="min-h-14 w-full rounded-lg border border-amber-900 bg-white px-4 font-bold text-amber-950">Start source pallet recount</button></form>}
              </div>;
            }
            if (missingCartons <= 0 && allocation.cartonsReleased < alternateCartons) return <p className="mt-3 rounded-lg border border-amber-700 bg-amber-50 p-3 text-base text-amber-950" role="alert">The carton count is complete, but this source was recorded with a condition exception. Supervisor disposition is required before dispatch.</p>;
            if (allocation.cartonsRecountedAvailable > 0) return <p className="mt-3 rounded-lg border border-blue-800 bg-blue-50 p-3 text-base text-blue-950" role="status">A supervisor confirmed {allocation.cartonsRecountedAvailable} cartons at this source pallet. Pick those cartons above before requesting an alternate for any remaining shortage.</p>;
            const recoveryRequest = recoveryRequests.find((request) => request.id === allocation.recoveryApprovalRequestId);
            if (recoveryRequest?.status === "approved") return <section className="mt-4 rounded-lg border border-emerald-800 bg-emerald-50 p-3 text-base text-emerald-950" role="status"><p>Alternate request {recoveryRequest.requestNumber} is approved for {alternateCartons} cartons.</p><form action={applyAlternate} className="mt-3"><input type="hidden" name="allocationId" value={allocation.id}/><input type="hidden" name="approvalRequestId" value={recoveryRequest.id}/><button className="min-h-14 w-full rounded-lg bg-brand-navy px-4 font-bold text-white">Reserve approved alternate pallet</button></form></section>;
            if (recoveryRequest && ["pending", "submitted"].includes(recoveryRequest.status)) return <p className="mt-3 rounded-lg border border-blue-800 bg-blue-50 p-3 text-base text-blue-950" role="status">Alternate request {recoveryRequest.requestNumber} is awaiting supervisor review. The source reservation remains held.</p>;
            if (allocation.cartonsReleased === alternateCartons && alternateCartons > 0) {
              const candidates = recoveryCandidates.filter((candidate) => candidate.itemId === allocation.itemId
                && Number(candidate.cartonsAvailable) >= alternateCartons
                && Number(candidate.availableUnits) >= alternateCartons * allocation.spq
                && Number(candidate.spq) === allocation.spq
                && !(candidate.palletCode === allocation.palletId && candidate.locationLabel === allocation.locationLabel && candidate.lotNumber === allocation.lotNumber));
              return candidates.length ? <form action={requestAlternate} className="mt-4 grid gap-3 rounded-lg border border-amber-700 bg-amber-50 p-3" aria-label={`Request alternate pallet for ${allocation.itemCode}`}>
                <h4 className="text-base font-bold text-amber-950">Request {alternateCartons} confirmed missing cartons from an alternate Pallet ID</h4>
                <p className="text-base text-amber-950">Choose an available pallet. A supervisor reviews the exact lot, location, Pallet ID, and quantity before any reservation changes.</p>
                <input type="hidden" name="allocationId" value={allocation.id}/>
                <SearchableSelect name="alternatePalletLocationAllocationId" required surface="floor" label="Available alternate pallet, lot, and location" placeholder="Search Pallet ID, lot, or location">
                  {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>
                    {candidate.palletCode} · Lot {candidate.lotNumber} · {candidate.locationLabel ?? "Location not named"} · {candidate.cartonsAvailable} available
                  </option>)}
                </SearchableSelect>
                <label className="grid gap-1 text-base font-semibold">Why is an alternate needed?<textarea name="reason" required minLength={10} maxLength={500} rows={3} className="rounded-lg border border-outline-variant p-3 text-base" placeholder="Summarize the recount and why the confirmed missing quantity needs an alternate." /></label>
                <button className="min-h-14 w-full rounded-lg bg-brand-navy px-4 font-bold text-white">Send for supervisor approval</button>
              </form> : <p className="mt-3 rounded-lg border border-amber-700 bg-amber-50 p-3 text-base text-amber-950" role="status">No eligible Pallet ID currently has {alternateCartons} available cartons. The confirmed shortage stays open and reservations remain held. Refresh after stock changes or ask a supervisor to review FIFO/FEFO availability.</p>;
            }
            return <section className="mt-4 rounded-lg border border-amber-700 bg-amber-50 p-3" aria-label={`Resolve source shortage for ${allocation.itemCode}`}>
              <h4 className="text-base font-bold text-amber-950">Recount {missingCartons} cartons not accounted for</h4>
              <p className="mt-1 text-base text-amber-950">Count this exact source Pallet ID at the shown lot and location. A supervisor reviews the count and posts only the confirmed missing quantity. Cartons found at the source return to the normal pick checklist.</p>
              <form action={startRecount} className="mt-3"><input type="hidden" name="allocationId" value={allocation.id}/><button className="min-h-14 w-full rounded-lg border border-amber-900 bg-white px-4 font-bold text-amber-950">Start source pallet recount</button></form>
            </section>;
          })()}
          </article>)}</div>
          </section>;
        })}</div>
      </section>;
    })}</div>}

    {!paused && <form action={pause} className="mt-6 rounded-xl border border-outline-variant bg-surface-white p-4">
      <input type="hidden" name="phase" value="source_pallet_pick"/><label className="grid gap-1 text-base font-semibold">Reason for pausing<input name="reason" required maxLength={500} className="min-h-14 rounded-lg border border-outline-variant px-3 text-base" /></label>
      <button className="mt-3 min-h-14 rounded-lg border border-outline-variant px-5 font-bold focus-visible:outline focus-visible:outline-2">Pause and keep reservations</button>
    </form>}
  </main>;
}
