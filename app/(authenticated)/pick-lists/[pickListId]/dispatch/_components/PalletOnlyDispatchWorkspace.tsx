"use client";

import { useState, type ReactNode } from "react";
import QRCode from "react-qr-code";
import { MobileQRScanner } from "@/components/barcode/MobileQRScanner";

type Line = { itemId: string; lotId: string; itemCode: string; lotNumber: string; cartons: number; quantity: number };
type Observation = { itemId: string; lotId: string; itemCode: string; lotNumber: string; cartons: number; quantity: number; condition: string };
type Candidate = { itemId: string; lotId: string; itemCode: string; lotNumber: string; spq: number };
type Manifest = { id: string; palletId: string; status: string; lines: Line[]; observations: Observation[]; matched: boolean; candidates: Candidate[]; observe: (formData: FormData) => void; recordPrint: () => Promise<{ ok: boolean; errors?: string[] }> };
type Allocation = { id: string; itemCode: string; lotNumber: string; sourcePalletId: string; location: string; spq: number; cartonsPicked: number; quantityPicked: number; assignedCartons: number; remainingCartons: number };

export function PalletOnlyDispatchWorkspace({ manifests, allocations, clientRequestId, create, dispatch, paused, pauseReason, pause, resume, expiryFields, expiryBlocked, releaseExpiry, feedback }: {
  manifests: Manifest[];
  allocations: Allocation[];
  clientRequestId: string;
  create: (formData: FormData) => void;
  dispatch: (formData: FormData) => void;
  paused: boolean;
  pauseReason?: string | null;
  pause: (formData: FormData) => void;
  resume: () => void;
  expiryFields: ReactNode;
  expiryBlocked: boolean;
  releaseExpiry: (formData: FormData) => void;
  feedback?: { role: "status" | "alert"; message: string } | null;
}) {
  const allVerified = manifests.length > 0 && manifests.every((manifest) => manifest.matched);
  return <main className="mx-auto min-h-screen max-w-3xl px-4 pb-28 pt-5" data-surface="floor">
    <header className="border-b border-outline-variant pb-5">
      <p className="text-base font-bold uppercase text-text-secondary">Outbound verification · step 4 of 5</p>
      <h1 className="mt-1 text-3xl font-bold">Verify and dispatch</h1>
      <p className="mt-2 text-base">Build as many outbound pallets as needed. Scan each Pallet ID, then count its item and lot quantities against its frozen manifest.</p>
    </header>

    {feedback && <p className="mt-4 rounded-xl border border-outline-variant bg-white p-4 text-base font-semibold" role={feedback.role} aria-live={feedback.role === "alert" ? "assertive" : "polite"}>{feedback.message}</p>}

    {paused ? <section className="mt-5 rounded-xl border-2 border-amber-700 bg-amber-50 p-4" role="status">
      <h2 className="text-lg font-bold">Dispatch paused</h2><p className="mt-1 text-base">{pauseReason || "Reservations remain held while paused."}</p>
      <form action={resume} className="mt-3"><button className="min-h-14 rounded-lg bg-brand-navy px-5 font-bold text-white">Resume dispatch</button></form>
    </section> : null}

    {!paused && allocations.length > 0 && <section className="mt-5 rounded-xl border border-outline-variant bg-white p-4">
      <h2 className="text-xl font-bold">Build outbound pallet</h2>
      <p className="mt-1 text-base">Assign cartons from each picked source row. A source row can be split across outbound pallets; assigned carton totals must equal the picked amount before dispatch.</p>
      <form action={create} className="mt-4 space-y-3">
        {allocations.map((allocation) => <fieldset key={allocation.id} className="rounded-lg border border-outline-variant p-3">
          <legend className="px-1 text-base font-bold">{allocation.itemCode} · Lot {allocation.lotNumber}</legend>
          <p className="text-base">Source Pallet {allocation.sourcePalletId} · {allocation.location}</p>
          <p className="text-base">Picked {allocation.cartonsPicked} cartons · {allocation.quantityPicked} units · {allocation.assignedCartons} already assigned</p>
          <input type="hidden" name="allocationId" value={allocation.id} />
          <label className="mt-2 grid gap-1 text-base font-semibold">Cartons for this outbound pallet
            <input name="cartons" type="number" min="0" max={allocation.remainingCartons} step="1" inputMode="numeric" defaultValue="0" aria-describedby={`remaining-${allocation.id}`} className="min-h-14 rounded-lg border px-3" />
          </label>
          <span id={`remaining-${allocation.id}`} className="text-base text-text-secondary">Up to {allocation.remainingCartons} cartons remain unassigned.</span>
        </fieldset>)}
        <input type="hidden" name="clientRequestId" value={clientRequestId} />
        <button className="min-h-14 w-full rounded-xl bg-brand-navy px-5 text-lg font-bold text-white">Create outbound Pallet ID and freeze manifest</button>
      </form>
    </section>}

    {manifests.map((manifest, manifestIndex) => <ManifestCard key={manifest.id} manifest={manifest} index={manifestIndex} paused={paused} />)}

    {manifests.length === 0 && allocations.length === 0 && <p role="status" className="mt-5 rounded-xl border p-4 text-base">No outbound quantities are ready. Complete source pallet picking first.</p>}
    {!paused && allocations.length === 0 && manifests.some((manifest) => !manifest.matched) && <p role="status" className="mt-5 rounded-xl border border-amber-500 bg-amber-50 p-4 text-base">All picked cartons are assigned. Resolve each pallet count before dispatch can continue.</p>}

    {expiryBlocked && !paused && <section className="mt-5 rounded-xl border-2 border-rose-800 bg-rose-50 p-4" role="alert">
      <h2 className="text-lg font-bold">Stock cannot be released</h2><p className="mt-1 text-base">A lot is past expiry under a blocking policy, held, or unavailable. Dispatch is blocked until the affected stock is reviewed.</p>
      <form action={releaseExpiry} className="mt-3 space-y-3"><p className="text-base">Release cancels this entire pick list and frees its reservations. Confirm that any physically picked cartons have been accounted for.</p>
        <label className="flex min-h-14 items-center gap-3 text-base"><input type="checkbox" name="physicallyReturned" value="yes" required className="size-5" />I accounted for and returned any physically picked cartons.</label>
        <label className="grid gap-1 text-base font-semibold">Reason for release<textarea name="recoveryReason" required maxLength={1000} rows={3} className="rounded-lg border p-3" /></label>
        <button className="min-h-14 rounded-lg border border-rose-800 px-5 font-bold">Release reservations</button>
      </form>
    </section>}

    {!paused && manifests.length > 0 && <form action={dispatch} className="mt-5">
      {expiryFields}
      <button disabled={!allVerified || expiryBlocked || allocations.length > 0} className="min-h-16 w-full rounded-xl bg-brand-navy px-5 text-lg font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
        {allVerified && allocations.length === 0 ? "Confirm dispatch" : "Dispatch blocked · complete pallet verification"}
      </button>
      <p role="status" aria-live="polite" className="mt-2 text-base">{allVerified && allocations.length === 0 ? "Every outbound pallet count is verified." : "Dispatch stays blocked until each picked carton is assigned and every outbound pallet is verified."}</p>
    </form>}

    {!paused && <form action={pause} className="mt-5 rounded-xl border border-outline-variant bg-white p-4">
      <label className="grid gap-1 text-base font-semibold">Reason for pausing<input name="reason" required maxLength={500} className="min-h-14 rounded-lg border px-3" /></label>
      <button className="mt-3 min-h-14 rounded-lg border px-5 font-bold">Pause and keep reservations</button>
    </form>}
  </main>;
}

function ManifestCard({ manifest, index, paused }: { manifest: Manifest; index: number; paused: boolean }) {
  const [scan, setScan] = useState("");
  const [printing, setPrinting] = useState(false);
  const [printMessage, setPrintMessage] = useState("");
  const expectedKeys = new Set(manifest.lines.map((line) => `${line.itemId}|${line.lotId}`));
  const unexpectedObservations = manifest.observations.filter((observation) =>
    !expectedKeys.has(`${observation.itemId}|${observation.lotId}`));
  const unresolvedUnexpected = unexpectedObservations.filter((observation) =>
    observation.cartons !== 0 || observation.quantity !== 0 || observation.condition !== "good");
  const clearedUnexpected = unexpectedObservations.filter((observation) =>
    observation.cartons === 0 && observation.quantity === 0 && observation.condition === "good");
  const [extraRows, setExtraRows] = useState<string[]>(() => unresolvedUnexpected.map((observation) => `saved:${observation.itemId}|${observation.lotId}`));
  const [nextExtraRow, setNextExtraRow] = useState(0);
  const [candidateSearch, setCandidateSearch] = useState<Record<string, string>>(() => Object.fromEntries(
    unresolvedUnexpected.map((observation) => [`saved:${observation.itemId}|${observation.lotId}`, observation.itemCode]),
  ));
  const saved = manifest.observations.length > 0;
  return <section className="mt-5 rounded-xl border border-outline-variant bg-white p-4">
    <h2 className="text-xl font-bold">Outbound pallet {index + 1}</h2>
    <p className="mt-1 text-base">Manifest status: {manifest.matched ? "Verified" : saved ? "Count needs review" : "Awaiting physical count"}</p>
    <div className="mt-3 rounded-xl border border-outline-variant p-3">
      <h3 className="font-bold">Pallet ID label</h3><p className="mt-1 font-mono text-base">{manifest.palletId}</p>
      <div className={`my-3 grid size-[50mm] max-w-full place-items-center border border-black bg-white p-2 print:p-2 ${printing ? "print-target" : ""}`}>
        <QRCode value={manifest.palletId} size={180} level="M" /><span className="font-mono text-base">{manifest.palletId}</span>
      </div>
      <button type="button" onClick={async () => {
        setPrintMessage("");
        const audit = await manifest.recordPrint();
        if (!audit.ok) { setPrintMessage("Print was not opened because the label event could not be recorded. Retry or contact a supervisor."); return; }
        setPrinting(true);
        requestAnimationFrame(() => { window.print(); window.setTimeout(() => setPrinting(false), 1000); });
        setPrintMessage("Print request recorded. Complete printing in the system dialog.");
      }} className="min-h-14 rounded-lg border px-4 font-bold">Print / reprint 2 × 2 in</button>
      {printMessage && <p role={printMessage.startsWith("Print was not") ? "alert" : "status"} aria-live="polite" className="mt-2 text-base">{printMessage}</p>}
      <p className="mt-2 text-base">Label contains only the Pallet ID and QR.</p>
    </div>
    {!paused && <form action={manifest.observe} className="mt-4 space-y-4">
      <label className="grid gap-1 text-base font-semibold">Scan this outbound Pallet ID
        <input required name="palletId" aria-label={`Scanned outbound Pallet ID for pallet ${index + 1}`} aria-describedby={`pallet-scan-help-${manifest.id}`} value={scan} onChange={(event) => setScan(event.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} className="min-h-14 rounded-lg border px-3 font-mono text-base" />
      </label>
      <p id={`pallet-scan-help-${manifest.id}`} className="text-base">Use a camera, handheld scanner, or type the Pallet ID. The scan must match this manifest.</p>
      <MobileQRScanner onScan={setScan} />
      {manifest.lines.map((line, lineIndex) => <fieldset key={`${line.itemId}-${line.lotId}`} className="rounded-xl border p-4">
        <legend className="px-1 text-lg font-bold">{line.itemCode} · Lot {line.lotNumber}</legend>
        <p id={`expected-counts-${manifest.id}-${lineIndex}`} className="text-base">Expected: {line.cartons} cartons · {line.quantity} units</p>
        {(() => {
          const previous = manifest.observations.find((observation) => observation.itemId === line.itemId && observation.lotId === line.lotId);
          return <>
        <input type="hidden" name={`itemId_${lineIndex}`} value={line.itemId} /><input type="hidden" name={`lotId_${lineIndex}`} value={line.lotId} />
        <label className="mt-3 grid gap-1 text-base font-semibold">Cartons observed<input required type="number" min="0" step="1" inputMode="numeric" name={`cartons_${lineIndex}`} defaultValue={previous?.cartons ?? line.cartons} aria-describedby={`expected-counts-${manifest.id}-${lineIndex}`} className="min-h-14 rounded-lg border px-3" /></label>
        <label className="mt-3 grid gap-1 text-base font-semibold">Units observed<input required type="number" min="0" step="1" inputMode="numeric" name={`quantity_${lineIndex}`} defaultValue={previous?.quantity ?? line.quantity} aria-describedby={`expected-counts-${manifest.id}-${lineIndex}`} className="min-h-14 rounded-lg border px-3" /></label>
        <label className="mt-3 grid gap-1 text-base font-semibold">Condition<select name={`condition_${lineIndex}`} defaultValue={previous?.condition ?? "good"} className="min-h-14 rounded-lg border bg-white px-3"><option value="good">Good</option><option value="missing">Missing</option><option value="extra">Extra</option><option value="damaged">Damaged</option></select></label>
          </>;
        })()}
      </fieldset>)}
      <section aria-labelledby={`unexpected-heading-${manifest.id}`} className="rounded-xl border border-amber-700 p-4">
        <h3 id={`unexpected-heading-${manifest.id}`} className="text-lg font-bold">Unexpected item or lot</h3>
        <p className="mt-1 text-base">Record what is physically present. If it differs from the frozen manifest, dispatch stays blocked. Recount the pallet; if the mismatch remains, keep it blocked and escalate. Do not change the confirmed pick quantities here.</p>
        {clearedUnexpected.length > 0 && <p role="status" className="mt-3 rounded-lg border border-emerald-700 bg-emerald-50 p-3">Recount cleared: {clearedUnexpected.map((observation) => `${observation.itemCode} · Lot ${observation.lotNumber}`).join("; ")} — 0 cartons remain on this pallet.</p>}
        {extraRows.map((row, index) => {
          const saved = row.startsWith("saved:")
            ? unexpectedObservations.find((observation) => row === `saved:${observation.itemId}|${observation.lotId}`)
            : undefined;
          const search = candidateSearch[row] ?? "";
          return <fieldset key={row} className="mt-3 grid gap-3 border-t pt-3">
          <legend className="font-semibold">Unexpected row {index + 1}</legend>
          {saved && <p className="text-base">Previously counted: {saved.cartons} cartons · {saved.quantity} units · {saved.condition}. After physically removing these contents, recount at zero and choose “Good / removed”.</p>}
          <label htmlFor={`extra-search-${manifest.id}-${row}`} className="grid gap-1 font-semibold">Search item code or lot number
            <input id={`extra-search-${manifest.id}-${row}`} type="search" value={search}
              onChange={(event) => setCandidateSearch((current) => ({ ...current, [row]: event.target.value }))}
              autoComplete="off" className="min-h-14 rounded-lg border px-3" />
          </label>
          <label className="grid gap-1 font-semibold">Select matching item and lot
            <select required name={`extra_source_${index}`} defaultValue={saved ? `${saved.itemId}:${saved.lotId}` : ""} className="min-h-14 rounded-lg border bg-white px-3">
              <option value="" disabled>Select an item and lot</option>
              {saved && !manifest.candidates.some((candidate) => candidate.itemId === saved.itemId && candidate.lotId === saved.lotId) && (
                <option value={`${saved.itemId}:${saved.lotId}`}>{saved.itemCode} · Lot {saved.lotNumber}</option>
              )}
              {manifest.candidates.filter((candidate) => {
                const query = search.trim().toLocaleLowerCase();
                return !query || candidate.itemCode.toLocaleLowerCase().includes(query) || candidate.lotNumber.toLocaleLowerCase().includes(query);
              }).map((candidate) => <option key={`${candidate.itemId}:${candidate.lotId}`} value={`${candidate.itemId}:${candidate.lotId}`}>
                {candidate.itemCode} · Lot {candidate.lotNumber}
              </option>)}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 font-semibold">Cartons found<input name={`extra_cartons_${index}`} type="number" min="0" step="1" inputMode="numeric" defaultValue={saved?.cartons ?? 0} className="min-h-14 rounded-lg border px-3" /></label>
            <label className="grid gap-1 font-semibold">Units found<input name={`extra_quantity_${index}`} type="number" min="0" step="1" inputMode="numeric" defaultValue={saved?.quantity ?? 0} className="min-h-14 rounded-lg border px-3" /></label>
          </div>
          <label className="grid gap-1 font-semibold">Condition<select name={`extra_condition_${index}`} defaultValue={saved?.condition ?? "extra"} className="min-h-14 rounded-lg border bg-white px-3"><option value="good">Good / removed</option><option value="extra">Extra is still present</option><option value="damaged">Damaged</option></select></label>
          {!saved && <button type="button" onClick={() => setExtraRows((rows) => rows.filter((value) => value !== row))} className="min-h-14 justify-self-start rounded-lg border px-3 font-semibold">Remove blank row</button>}
        </fieldset>;
        })}
        <button type="button" onClick={() => { setExtraRows((rows) => [...rows, `draft:${nextExtraRow}`]); setNextExtraRow((value) => value + 1); }} className="mt-3 min-h-14 rounded-lg border border-amber-800 px-4 font-bold">Add unexpected item or lot</button>
      </section>
      <label className="grid gap-1 text-base font-semibold">Recount note (required after a previous count)<input name="recountReason" required={saved} autoComplete="off" className="min-h-14 rounded-lg border px-3" /></label>
      <button className="min-h-14 w-full rounded-xl bg-brand-navy px-5 text-lg font-bold text-white">Record pallet count</button>
    </form>}
    {manifest.matched && <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-emerald-700 bg-emerald-50 p-3 font-semibold">Pallet ID and item/lot quantities verified. This pallet is ready for dispatch.</p>}
    <style>{`@page{size:50mm 50mm;margin:0}@media print{body *{visibility:hidden!important}.print-target,.print-target *{visibility:visible!important}.print-target{position:absolute;left:0;top:0;width:50mm;height:50mm;box-sizing:border-box}}`}</style>
  </section>;
}
