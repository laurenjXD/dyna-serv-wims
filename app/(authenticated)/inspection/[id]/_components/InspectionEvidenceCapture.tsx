"use client";

import { FormEvent, useState } from "react";
import { useOfflineStatus } from "@/lib/offline/provider";

export function InspectionEvidenceCapture({ inspectionCaseId }: { inspectionCaseId: string }) {
  const { currentUserId, connectivity, queueObservation, queueInspectionPhoto, retrySync } = useOfflineStatus();
  const [kind, setKind] = useState<"note" | "measurement" | "photo">("note");
  const [note, setNote] = useState("");
  const [measurement, setMeasurement] = useState("");
  const [unit, setUnit] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function saveEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentUserId) { setMessage("Sign in again before capturing inspection evidence."); return; }
    setBusy(true);
    setMessage("");
    try {
      let operationId: string;
      if (kind === "photo") {
        if (!photo) throw new Error("Choose a photo to attach.");
        operationId = await queueInspectionPhoto(inspectionCaseId, photo);
      } else if (kind === "note") {
        operationId = await queueObservation("inspection_observation", { inspectionCaseId, evidenceType: "note", payload: note.trim() });
      } else {
        const value = Number(measurement);
        if (!Number.isFinite(value) || !unit.trim()) throw new Error("Enter a measurement and its unit.");
        operationId = await queueObservation("inspection_observation", { inspectionCaseId, evidenceType: "measurement",
          payload: JSON.stringify({ value, unit: unit.trim() }) });
      }
      setNote(""); setMeasurement(""); setUnit(""); setPhoto(null);
      if (connectivity === "online") {
        const results = await retrySync();
        const outcome = results.find((result) => result.entry.id === operationId)?.outcome;
        setMessage(outcome === "applied" || outcome === "duplicate"
          ? "Inspection evidence was saved to this case."
          : outcome === "conflict"
            ? "The case changed before this evidence synced. Review the case and Sync status."
            : outcome === "rejected"
              ? "The evidence could not be accepted. Review Sync status and ask a supervisor if the case changed."
              : "Evidence is queued on this device. Server confirmation is still pending.");
      } else {
        setMessage("Evidence is saved on this device and will sync when the connection returns.");
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      setMessage(["Choose a photo to attach.", "Enter a measurement and its unit."].includes(reason) ? reason
        : reason === "inspection_photo_size_or_type_invalid" ? "Choose a JPEG, PNG, or WebP photo no larger than 5 MB."
          : "Evidence could not be saved on this device. Keep this case open and try again.");
    } finally { setBusy(false); }
  }

  return <section className="rounded-2xl border border-outline-variant bg-surface-white p-4 shadow-sm sm:p-6" aria-labelledby="inspection-evidence-heading">
    <h2 id="inspection-evidence-heading" className="text-xl font-bold text-heading">Inspection evidence</h2>
    <p className="mt-1 text-base text-text-secondary">Notes, measurements, and photos are evidence only. They do not move stock or close this case.</p>
    <form onSubmit={saveEvidence} className="mt-4 grid gap-4">
      <label className="grid gap-1 text-base font-semibold">Evidence type
        <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className="min-h-14 rounded-lg border border-outline-variant bg-white px-3 text-base">
          <option value="note">Note</option><option value="measurement">Measurement</option><option value="photo">Photo</option>
        </select>
      </label>
      {kind === "note" && <label className="grid gap-1 text-base font-semibold">Inspection note
        <textarea value={note} onChange={(event) => setNote(event.target.value)} required maxLength={2000} rows={4} className="rounded-lg border border-outline-variant px-3 py-3 text-base" />
      </label>}
      {kind === "measurement" && <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-base font-semibold">Measured value<input value={measurement} onChange={(event) => setMeasurement(event.target.value)} required type="number" step="any" inputMode="decimal" className="min-h-14 rounded-lg border border-outline-variant px-3 text-base" /></label>
        <label className="grid gap-1 text-base font-semibold">Unit<input value={unit} onChange={(event) => setUnit(event.target.value)} required maxLength={24} className="min-h-14 rounded-lg border border-outline-variant px-3 text-base" placeholder="e.g. mm" /></label>
      </div>}
      {kind === "photo" && <label className="grid gap-1 text-base font-semibold">Photo (JPEG, PNG, or WebP; up to 5 MB)
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" required onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} className="min-h-14 rounded-lg border border-outline-variant p-3 text-base" />
      </label>}
      <button disabled={busy} className="min-h-16 w-full rounded-xl bg-brand-navy px-5 text-lg font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-60">
        {busy ? "Saving evidence…" : "Save evidence"}
      </button>
      {connectivity === "offline" && <p className="text-base font-semibold text-amber-950" role="status">Offline: evidence will stay on this device until it can sync. Case changes require a connection.</p>}
      {message && <p className="rounded-lg border border-outline-variant bg-surface-light-grey p-3 text-base" role="status" aria-live="polite">{message}</p>}
    </form>
  </section>;
}
