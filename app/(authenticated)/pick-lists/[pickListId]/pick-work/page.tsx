import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db/client";
import { getPickList } from "@/lib/db/queries/withdrawals";
import { getPalletPickPlan } from "@/lib/db/queries/withdrawals";
import { getSavedWarehouseLayout, operationalMapCells } from "@/lib/db/queries/warehouse-layout";
import { pausePickList, recordPalletPick, resumePickList } from "@/lib/actions/withdrawals";
import { applyApprovedShortPickAlternate, requestShortPickAlternate } from "@/lib/actions/short-pick-recovery";
import { locations } from "@/lib/db/schema/locations";
import { createPickSourceRecount } from "@/lib/actions/cycle-count";
import { palletLocationAllocations } from "@/lib/db/schema/pallet_allocations";
import { pallets } from "@/lib/db/schema/pallets";
import { palletContents } from "@/lib/db/schema/mixed_pallet_receiving";
import { items } from "@/lib/db/schema/items";
import { lots } from "@/lib/db/schema/lots";
import { lotLocationBalances } from "@/lib/db/schema/lot_location_balances";
import { approvalRequests } from "@/lib/db/schema/approvals";
import { evaluateExpiry } from "@/lib/inventory/expiry-policy";
import { PalletPickWorkspace } from "./_components/PalletPickWorkspace";

export default async function PalletPickPage({ params, searchParams }: { params: Promise<{ pickListId: string }>; searchParams?: Promise<{ result?: string; error?: string; request?: string; resumed?: string }> }) {
  const { pickListId } = await params;
  const query = await searchParams;
  const resolver = await createPageResolver();
  if ((await requirePermission(resolver, "pick_list.execute")).kind !== "authorized") notFound();
  const list = await getPickList(db, pickListId);
  if (!list) notFound();
  if (list.deletedAt) redirect("/pick-lists");
  if (list.status === "dispatched") redirect("/outgoing");
  if (list.status === "picked") redirect(`/pick-lists/${pickListId}/dispatch`);
  if (list.status !== "allocated" || !list.approvedAt) redirect(`/pick-lists/${pickListId}/pick`);
  const plan = await getPalletPickPlan(db, pickListId);
  const recoveryAllocations = plan.allocations.filter((allocation) => allocation.status === "short"
    && allocation.cartonsDamaged === 0 && allocation.cartonsRecountedAvailable === 0
    && allocation.cartonsReleased > 0);
  const recoveryItemIds = [...new Set(recoveryAllocations.map((allocation) => allocation.itemId))];
  const recoveryCandidates = recoveryItemIds.length ? await db.select({ id: palletLocationAllocations.id,
    itemId: palletLocationAllocations.itemId, palletCode: pallets.palletId, lotNumber: lots.lotNumber,
    locationLabel: locations.label, cartonsAvailable: sql<number>`GREATEST(0, ${palletLocationAllocations.cartonCount}
      - COALESCE((SELECT SUM(m.cartons_removed) FROM public.pallet_allocation_movements m
        WHERE m.pallet_content_id = ${palletLocationAllocations.palletContentId} AND m.location_id = ${palletLocationAllocations.locationId}), 0)
      - COALESCE((SELECT SUM(GREATEST(0, pa.cartons_reserved - pa.cartons_released)) FROM public.pallet_pick_allocations pa
        WHERE pa.pallet_content_id = ${palletLocationAllocations.palletContentId} AND pa.source_location_id = ${palletLocationAllocations.locationId}
          AND pa.status IN ('reserved','picked','short')), 0))`,
    availableUnits: sql<number>`${lotLocationBalances.qtyRemaining} - ${lotLocationBalances.qtyCommitted}`,
    spq: palletLocationAllocations.spqSnapshot, expiryDate: lots.expiryDate, expiryPolicy: items.expiryPolicy,
    lotStatus: lots.status, isPerishable: items.isPerishable,
  }).from(palletLocationAllocations).innerJoin(pallets, eq(pallets.id, palletLocationAllocations.palletUuid))
    .innerJoin(palletContents, eq(palletContents.id, palletLocationAllocations.palletContentId))
    .innerJoin(items, eq(items.id, palletLocationAllocations.itemId)).innerJoin(lots, eq(lots.id, palletLocationAllocations.lotId))
    .innerJoin(locations, eq(locations.id, palletLocationAllocations.locationId))
    .innerJoin(lotLocationBalances, and(eq(lotLocationBalances.lotId, palletLocationAllocations.lotId), eq(lotLocationBalances.locationId, palletLocationAllocations.locationId)))
    .where(and(inArray(items.id, recoveryItemIds), eq(lots.flowType, list.flowType as "vmi" | "trading" | "supplies"), eq(lots.status, "available"), eq(pallets.status, "active"),
      eq(locations.isActive, true), eq(locations.locationType, "storage"),
      sql`COALESCE(${lots.ownerPartyId}, ${items.defaultSupplierPartyId}) = ${list.customerPartyId}`))
    .orderBy(asc(sql`CASE WHEN ${items.isPerishable} THEN ${lots.expiryDate} END`), asc(lots.createdAt), asc(pallets.palletId))
    .then((rows) => rows.filter((candidate) => evaluateExpiry({ lotStatus: candidate.lotStatus,
      expiryDate: candidate.expiryDate == null ? null : String(candidate.expiryDate), expiryPolicy: candidate.expiryPolicy,
      isPerishable: candidate.isPerishable }).eligible)) : [];
  const recoveryRequestIds = [...new Set(recoveryAllocations.map((allocation) => allocation.recoveryApprovalRequestId).filter((id): id is string => Boolean(id)))];
  const recoveryRequests = recoveryRequestIds.length ? await db.select({ id: approvalRequests.id, status: approvalRequests.status,
    requestNumber: approvalRequests.requestNumber }).from(approvalRequests).where(inArray(approvalRequests.id, recoveryRequestIds)) : [];
  const inspectionLocations = await db.select({ id: locations.id, label: sql<string>`COALESCE(${locations.label}, ${locations.id}::text)` })
    .from(locations).where(and(eq(locations.isActive, true), eq(locations.locationType, "inspection")))
    .orderBy(asc(locations.label));
  let mapAvailable = true;
  let racks: Array<{ rack: string; x: number; y: number; width: number; height: number }> = [];
  let mapLocations: Array<{ id: string | null; label: string; x: number; y: number }> = [];
  try {
    const layout = await getSavedWarehouseLayout(db);
    racks = layout.racks.map(({ rack, x, y, width, height }) => ({ rack, x, y, width, height }));
    mapLocations = operationalMapCells(layout).map((cell) => ({
      id: cell.locationId,
      label: cell.label,
      x: cell.x + cell.width / 2,
      y: cell.y + cell.height / 2,
    }));
  } catch {
    mapAvailable = false;
  }

  async function recordPick(formData: FormData) {
    "use server";
    const result = await recordPalletPick(await createPageResolver(), pickListId, {
      allocationId: String(formData.get("allocationId") ?? ""),
      atListedLocationConfirmed: formData.get("atListedLocationConfirmed") === "yes",
      cartonsPicked: Number(formData.get("cartonsPicked")),
      cartonsDamaged: Number(formData.get("cartonsDamaged") ?? 0),
      inspectionLocationId: String(formData.get("inspectionLocationId") ?? "") || undefined,
      notes: String(formData.get("notes") ?? ""),
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "pick_failed")}`);
    const resultState = result.recounted ? "recounted" : Number(formData.get("cartonsDamaged") ?? 0) > 0 ? "inspection" : result.short ? "variance" : "recorded";
    redirect(`/pick-lists/${pickListId}/pick-work?result=${resultState}`);
  }
  async function pause(formData: FormData) {
    "use server";
    const result = await pausePickList(await createPageResolver(), pickListId, { reason: String(formData.get("reason") ?? ""), phase: "source_pallet_pick" });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "pause_failed")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?paused=1`);
  }
  async function resume() {
    "use server";
    const result = await resumePickList(await createPageResolver(), pickListId);
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "resume_failed")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?resumed=1`);
  }
  async function startRecount(formData: FormData) {
    "use server";
    const result = await createPickSourceRecount(await createPageResolver(), pickListId,
      String(formData.get("allocationId") ?? ""), randomUUID());
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.reason)}`);
    redirect(`/inventory?tab=stock-count&count=${encodeURIComponent(result.sessionId!)}`);
  }
  async function requestAlternate(formData: FormData) {
    "use server";
    const result = await requestShortPickAlternate(await createPageResolver(), {
      pickListId, allocationId: String(formData.get("allocationId") ?? ""),
      alternatePalletLocationAllocationId: String(formData.get("alternatePalletLocationAllocationId") ?? ""),
      reason: String(formData.get("reason") ?? ""), idempotencyKey: randomUUID(),
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "unable_to_request_alternate_pick")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?result=alternateRequested&request=${encodeURIComponent(result.requestNumber)}`);
  }
  async function applyAlternate(formData: FormData) {
    "use server";
    const result = await applyApprovedShortPickAlternate(await createPageResolver(), {
      pickListId, allocationId: String(formData.get("allocationId") ?? ""), approvalRequestId: String(formData.get("approvalRequestId") ?? ""),
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "unable_to_apply_alternate_pick")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?result=alternateApplied`);
  }

  const resultMessage = query?.result === "recorded"
    ? "Picked quantity saved. Continue with any remaining location stops."
    : query?.result === "inspection"
      ? "Good picks were recorded and damaged cartons were moved to Inspection. Review the linked case and complete a source recount for any unaccounted cartons."
    : query?.result === "variance"
      ? "The observed quantity was saved with a variance. Dispatch remains blocked until a supervisor resolves it."
        : query?.result === "recounted"
          ? "The cartons confirmed by the source recount were recorded. Continue with any remaining cartons at this pallet or the approved alternate source."
        : query?.result === "alternateRequested"
          ? `Alternate-source request ${query.request ?? ""} was sent for supervisor review. Reservations remain held until it is approved.`
        : query?.result === "alternateApplied"
          ? "The approved alternate pallet is reserved. Add it to the pick checklist and record the cartons picked there."
          : query?.resumed === "1"
            ? "Picking resumed. Review the current source pallet counts before recording more cartons."
        : null;
  const errorMessages: Record<string, string> = {
    invalid_input: "Check the carton count and condition, then confirm you are at the listed location.",
    picked_quantity_exceeds_allocation: "The entered count is greater than the reserved quantity. Enter the quantity physically picked.",
    allocation_already_recorded: "This source allocation already has a recorded count. Review the current status before continuing.",
    pick_list_paused: "This pick list is paused. Resume it before recording another quantity.",
    wrong_source_location: "This allocation is assigned to a different location. Return to the listed location and review the allocation.",
    network_restricted: "Connect to the approved warehouse network before recording picked quantities.",
    unable_to_record_pallet_pick: "The picked quantity could not be saved. No success was recorded; refresh the page and try again.",
    alternate_source_unavailable: "That pallet no longer has enough available cartons. Refresh the list and choose another available source.",
    alternate_source_expiry_blocked: "That lot is outside the current expiry policy. Choose a currently eligible FIFO/FEFO source.",
    damaged_pick_requires_disposition: "Damage must be resolved by a supervisor before an alternate-source request can be submitted.",
    recovery_request_already_open: "An alternate-source request is already awaiting a decision for this short pick.",
    approval_stale: "The approved alternate source changed or is no longer available. Refresh the pick list and request a new review.",
    invalid_reason: "Enter at least 10 characters explaining the short count and proposed alternate source.",
    unable_to_request_alternate_pick: "The alternate-source request could not be saved. Refresh the pick list and try again.",
    unable_to_apply_alternate_pick: "The approved alternate could not be reserved. Refresh the pick list and review its availability.",
    source_has_other_open_reservations: "A supervisor must resolve other open reservations on this source pallet and location before recounting it.",
    source_recount_surplus_blocked: "This source recount cannot increase inventory. Enter the confirmed physical quantity at or below the system snapshot.",
    source_recount_target_changed: "The source allocation changed after this recount started. Refresh the pick list and begin a new recount.",
    independent_supervisor_required: "A supervisor who did not start the source recount must approve it before the adjustment can be posted.",
    recounted_pick_exceeds_available: "Enter a positive carton count no greater than the quantity the supervisor confirmed on this pallet.",
    posted_source_recount_required: "The approved source recount is not posted. Refresh or ask an authorized supervisor to complete the recount review.",
    recounted_source_quantity_changed: "The source balance changed after the recount. Stop picking and ask a supervisor to review the pallet and location.",
    short_pick_required: "A source recount is available only for a recorded short pick.",
  };
  const errorMessage = query?.error ? (errorMessages[query.error] ?? "The picked quantity could not be recorded. Review the allocation and try again.") : null;
  return <PalletPickWorkspace items={plan.items} allocations={plan.allocations} inspectionLocations={inspectionLocations} racks={racks} mapLocations={mapLocations} mapAvailable={mapAvailable} recoveryCandidates={recoveryCandidates} recoveryRequests={recoveryRequests} paused={Boolean(list.pausedAt)} pauseReason={list.pauseReason} recordPick={recordPick} startRecount={startRecount} requestAlternate={requestAlternate} applyAlternate={applyAlternate} pause={pause} resume={resume} resultMessage={resultMessage} errorMessage={errorMessage} />;
}
