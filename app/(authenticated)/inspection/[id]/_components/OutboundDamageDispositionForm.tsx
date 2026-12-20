"use client";

import { useState } from "react";
import { AlertTriangle, Building2, Loader2 } from "@/components/ui/icons";

type OutboundDisposition = "write_off" | "return_to_party";

export function OutboundDamageDispositionForm({
  quantity,
  itemUom,
  onSubmitAction,
}: {
  quantity: number;
  itemUom: string;
  onSubmitAction: (formData: FormData) => Promise<void>;
}) {
  const [disposition, setDisposition] = useState<OutboundDisposition>("write_off");
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <form
      action={async (formData) => {
        setIsSubmitting(true);
        try {
          await onSubmitAction(formData);
        } finally {
          setIsSubmitting(false);
        }
      }}
      className="space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-elevation-1 sm:p-6"
      aria-labelledby="outbound-disposition-title"
    >
      <div>
        <h2 id="outbound-disposition-title" className="font-heading text-lg font-bold text-text-primary">
          Supervisor disposition
        </h2>
        <p className="mt-1 font-body text-sm text-text-secondary">
          Confirm the disposition for all {quantity} {itemUom} held on this Pallet ID. The customer demand remains open.
        </p>
      </div>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Choose a disposition</legend>
        <button
          type="button"
          aria-pressed={disposition === "write_off"}
          onClick={() => setDisposition("write_off")}
          className={`flex min-h-16 items-start gap-3 rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
            disposition === "write_off" ? "border-rose-500 bg-rose-50" : "border-border bg-surface hover:bg-surface-light-grey/40"
          }`}
        >
          <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-rose-700" />
          <span>
            <span className="block font-label text-sm font-bold text-text-primary">Write off</span>
            <span className="mt-1 block font-body text-xs text-text-secondary">Remove the held damaged quantity from warehouse stock.</span>
          </span>
        </button>
        <button
          type="button"
          aria-pressed={disposition === "return_to_party"}
          onClick={() => setDisposition("return_to_party")}
          className={`flex min-h-16 items-start gap-3 rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
            disposition === "return_to_party" ? "border-primary bg-primary/5" : "border-border bg-surface hover:bg-surface-light-grey/40"
          }`}
        >
          <Building2 size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
          <span>
            <span className="block font-label text-sm font-bold text-text-primary">Return to party</span>
            <span className="mt-1 block font-body text-xs text-text-secondary">Record that the held quantity leaves warehouse ownership and stock.</span>
          </span>
        </button>
      </fieldset>
      <input type="hidden" name="disposition" value={disposition} />

      <div className="space-y-2">
        <label htmlFor="outbound-disposition-notes" className="block font-label text-sm font-semibold text-text-primary">
          Disposition reason
        </label>
        <textarea
          id="outbound-disposition-notes"
          name="notes"
          required
          minLength={10}
          maxLength={500}
          rows={3}
          placeholder="Record the supervisor’s inspection finding and decision."
          aria-describedby="outbound-disposition-hold-note"
          className="w-full rounded-xl border border-border bg-background px-3 py-3 text-base text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        />
        <p id="outbound-disposition-hold-note" className="font-body text-xs text-text-secondary">
          If the quantity must stay on hold, leave this case open. Only a confirmed write-off or return removes it from stock and enables the separate alternate-pick approval.
        </p>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-label text-base font-bold text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {isSubmitting ? <Loader2 size={18} aria-hidden="true" className="animate-spin" /> : null}
        {isSubmitting ? "Recording disposition…" : "Confirm disposition"}
      </button>
      <p aria-live="polite" className="sr-only">{isSubmitting ? "Recording the outbound inspection disposition." : ""}</p>
    </form>
  );
}
