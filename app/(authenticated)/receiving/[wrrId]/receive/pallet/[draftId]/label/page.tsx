import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "react-qr-code";
import { and, eq, inArray } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db/client";
import { receivingPalletDrafts } from "@/lib/db/schema/mixed_pallet_receiving";
import { releaseReceivingPalletDraft } from "@/lib/actions/receiving-pallet-drafts";
import { PrintPalletLabelButton } from "./PrintPalletLabelButton";
import { getWrrDocument } from "@/lib/db/queries/receiving";
import { ReceivingStepper } from "@/components/receiving/ReceivingStepper";
import "./PalletLabelPrint.css";

export default async function ReceivingPalletLabelPage({ params, searchParams }: { params: Promise<{ wrrId: string; draftId: string }>; searchParams: Promise<{ released?: string; releaseError?: string; location?: string; requestId?: string; batchTotal?: string }> }) {
  const { wrrId, draftId } = await params;
  const query = await searchParams;
  const resolver = await createPageResolver();
  if ((await requirePermission(resolver, "receiving.scan")).kind !== "authorized") notFound();
  const wrr = await getWrrDocument(db, wrrId);
  if (!wrr) notFound();
  const draftRows = await db.select({ id: receivingPalletDrafts.id, palletId: receivingPalletDrafts.palletId, status: receivingPalletDrafts.status })
    .from(receivingPalletDrafts).where(and(eq(receivingPalletDrafts.wrrId, wrrId), inArray(receivingPalletDrafts.status, ["staged", "committed"])));
  const draft = draftRows.find((row) => row.id === draftId);
  if (!draft) notFound();
  const draftIds = draftRows.map((row) => row.id);
  const labelDrafts = draft.status === "staged" ? draftRows.filter((row) => row.status === "staged") : [draft];

  async function releaseDraft() {
    "use server";
    const actionResolver = await createPageResolver();
    const result = await releaseReceivingPalletDraft(actionResolver, { draftId });
    if (result.ok) redirect(`/receiving/${wrrId}/receive/pallet/new?released=1`);
    redirect(`/receiving/${wrrId}/receive/pallet/${draftId}/label?releaseError=${result.code}`);
  }

  return (
    <main className="pallet-label-print-root mx-auto min-h-screen max-w-2xl bg-slate-50 px-4 py-4 text-slate-950">
      {draft.status === "staged" ? <Link href={`/receiving/${wrrId}/receive/pallet/new`} className="print:hidden inline-flex min-h-14 items-center rounded-lg border border-outline-variant/60 bg-surface-white px-4 text-base font-bold text-brand-navy hover:bg-brand-blue/5">← Back to pallet contents · {wrr.wrrNumber}</Link> : <Link href={`/receiving/${wrrId}`} className="print:hidden inline-flex min-h-14 items-center rounded-lg border border-outline-variant/60 bg-surface-white px-4 text-base font-bold text-brand-navy hover:bg-brand-blue/5">← Back to WRR overview · {wrr.wrrNumber}</Link>}
      {query.released === "1" && <p role="status" className="print:hidden mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-base text-emerald-900">The staged pallet was released. Its carton quantity is available for a new pallet.</p>}
      {query.releaseError && <p role="alert" className="print:hidden mb-4 rounded-lg border border-rose-300 bg-rose-50 p-3 text-base text-rose-900">The staged pallet could not be released. Refresh this page and try again.</p>}
      <div className="print:hidden"><ReceivingStepper current="qr" completed={["grouping"]} links={{ grouping: `/receiving/${wrrId}/receive/pallet/new` }} /></div>
      <p className="mt-3 text-base font-semibold uppercase tracking-wide text-slate-700 print:hidden">Pallet QR · Step 2 of 4</p>
      <h1 className="mt-1 text-2xl font-bold print:hidden">Print and apply the label</h1>
      <p className="mt-4 text-base font-semibold text-slate-700 print:hidden">Pallet labels · {labelDrafts.length}</p>
      <p className="mt-1 text-base text-slate-700 print:hidden">Each label is 2 × 2 inches and contains only the Pallet ID QR and its readable ID. Print the label, attach it to the pallet, then scan it.</p>
      <section className="mt-2 grid gap-3 sm:grid-cols-2 print:block">
        {labelDrafts.map((labelDraft) => {
          return <article key={labelDraft.id} className="pallet-label-print-card rounded-xl border-2 border-slate-900 bg-white p-3 text-center print:mt-0 print:max-w-none print:border-0">
            <div className="pallet-label-print-qr mx-auto flex w-fit items-center justify-center bg-white p-1" role="img" aria-label={`QR code for pallet ${labelDraft.palletId}`}><QRCode value={labelDraft.palletId} size={360} level="M" /></div>
            <p className="pallet-label-print-id break-all font-mono text-base font-bold">{labelDraft.palletId}</p>
          </article>;
        })}
      </section>
      <div className="mx-auto mt-5 max-w-sm space-y-3 print:hidden">
        <p className="text-base text-slate-700">{draft.status === "committed" ? "These pallet labels were placed. Reprinting keeps each Pallet ID." : "Print this ID-only label, attach it to the pallet, then scan it before choosing a location."}</p>
        <PrintPalletLabelButton labelCount={labelDrafts.length} />
        {draft.status === "staged" && <>
          <Link href={`/receiving/${wrrId}/receive/pallet/${draftId}/place?requestId=${encodeURIComponent(query.requestId ?? "")}&batchTotal=${labelDrafts.length}`} className="flex min-h-16 items-center justify-center rounded-lg bg-primary px-4 text-base font-bold text-white hover:bg-primary/90 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">Continue to scan the Pallet ID</Link>
          <form action={releaseDraft}>
            <button type="submit" className="flex min-h-14 w-full items-center justify-center rounded-lg border border-rose-300 px-4 text-base font-bold text-rose-800 hover:bg-rose-50 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500">Release draft and recount</button>
          </form>
        </>}
      </div>
    </main>
  );
}
