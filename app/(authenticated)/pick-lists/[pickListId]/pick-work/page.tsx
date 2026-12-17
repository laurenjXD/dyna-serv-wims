import { notFound, redirect } from "next/navigation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db/client";
import { getPickList } from "@/lib/db/queries/withdrawals";
import { getPalletPickPlan } from "@/lib/db/queries/withdrawals";
import { getSavedWarehouseLayout, operationalMapCells } from "@/lib/db/queries/warehouse-layout";
import { pausePickList, recordPalletPick, resumePickList } from "@/lib/actions/withdrawals";
import { applyApprovedShortPickAlternate, requestShortPickAlternate } from "@/lib/actions/short-pick-recovery";
import { approvalDecisions, approvalRequests } from "@/lib/db/schema/approvals";
import { palletLocationAllocations } from "@/lib/db/schema/pallet_allocations";
import { pallets } from "@/lib/db/schema/pallets";
import { palletContents } from "@/lib/db/schema/mixed_pallet_receiving";
import { lots } from "@/lib/db/schema/lots";
import { items } from "@/lib/db/schema/items";
import { locations } from "@/lib/db/schema/locations";
import { lotLocationBalances } from "@/lib/db/schema/lot_location_balances";
import { evaluateExpiry } from "@/lib/inventory/expiry-policy";
import { PalletPickWorkspace } from "./_components/PalletPickWorkspace";

export default async function PalletPickPage({ params, searchParams }: { params: Promise<{ pickListId: string }>; searchParams?: Promise<{ result?: string; error?: string; request?: string }> }) {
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
  const shortAllocations = plan.allocations.filter((allocation) => allocation.status === "short");
  const itemIds = [...new Set(shortAllocations.map((allocation) => allocation.itemId))];
  const candidateRows = itemIds.length ? await db.select({
    id: palletLocationAllocations.id, itemId: palletLocationAllocations.itemId,
    palletId: pallets.palletId, lotId: lots.id, lotNumber: lots.lotNumber,
    locationId: locations.id, locationLabel: locations.label, itemCode: items.code,
    spq: palletLocationAllocations.spqSnapshot, expiresAt: lots.expiryDate,
    receivedAt: lots.createdAt, lotStatus: lots.status,
    expiryPolicy: items.expiryPolicy, isPerishable: items.isPerishable,
    availableCartons: sql<number>`GREATEST(0, LEAST(
      ${palletLocationAllocations.cartonCount}
      - COALESCE((SELECT SUM(m.cartons_removed) FROM public.pallet_allocation_movements m
        WHERE m.pallet_content_id = ${palletLocationAllocations.palletContentId}
          AND m.location_id = ${palletLocationAllocations.locationId}), 0)
      - COALESCE((SELECT SUM(GREATEST(0, pa.cartons_reserved - pa.cartons_released))
        FROM public.pallet_pick_allocations pa
        WHERE pa.pallet_content_id = ${palletLocationAllocations.palletContentId}
          AND pa.source_location_id = ${palletLocationAllocations.locationId}
          AND pa.status IN ('reserved','picked','short')), 0),
      FLOOR(GREATEST(0, ${lotLocationBalances.qtyRemaining} - ${lotLocationBalances.qtyCommitted})
        / NULLIF(${palletLocationAllocations.spqSnapshot}, 0))
    ))`,
  }).from(palletLocationAllocations)
    .innerJoin(pallets, eq(pallets.id, palletLocationAllocations.palletUuid))
    .innerJoin(palletContents, eq(palletContents.id, palletLocationAllocations.palletContentId))
    .innerJoin(lots, eq(lots.id, palletLocationAllocations.lotId))
    .innerJoin(items, eq(items.id, palletLocationAllocations.itemId))
    .innerJoin(locations, eq(locations.id, palletLocationAllocations.locationId))
    .innerJoin(lotLocationBalances, and(eq(lotLocationBalances.lotId, lots.id), eq(lotLocationBalances.locationId, locations.id)))
    .where(and(inArray(palletLocationAllocations.itemId, itemIds), eq(palletContents.itemId, palletLocationAllocations.itemId),
      eq(lots.flowType, list.flowType as typeof lots.flowType.enumValues[number]), eq(lots.status, "available"),
      eq(pallets.status, "active"), eq(locations.isActive, true), eq(locations.locationType, "storage"),
      sql`COALESCE(${lots.ownerPartyId}, ${items.defaultSupplierPartyId}) = ${list.customerPartyId}`))
    .orderBy(sql`CASE WHEN ${items.isPerishable} THEN ${lots.expiryDate} END ASC NULLS LAST`, asc(lots.createdAt), asc(lots.lotNumber), asc(locations.label)) as Array<{
      id: string; itemId: string; palletId: string; lotId: string; lotNumber: string; locationId: string;
      locationLabel: string; itemCode: string; spq: number; expiresAt: string | null; receivedAt: Date;
      lotStatus: string; expiryPolicy: string; isPerishable: boolean; availableCartons: number;
    }> : [];
  const recoveryCandidates = candidateRows.filter((candidate) => evaluateExpiry({ lotStatus: candidate.lotStatus,
    expiryDate: candidate.expiresAt, expiryPolicy: candidate.expiryPolicy as never, isPerishable: candidate.isPerishable }).eligible);
  const requestIds = [...new Set(shortAllocations.map((allocation) => allocation.recoveryApprovalRequestId).filter((id): id is string => Boolean(id)))];
  const recoveryRequests = requestIds.length ? await db.select({ id: approvalRequests.id,
    requestNumber: approvalRequests.requestNumber, status: approvalRequests.status,
    expiryAt: approvalRequests.expiryAt,
    outcome: approvalDecisions.outcome, decisionReason: approvalDecisions.reason,
  }).from(approvalRequests).leftJoin(approvalDecisions, eq(approvalDecisions.requestId, approvalRequests.id))
    .where(inArray(approvalRequests.id, requestIds)).then((rows) => rows.map((row) => ({
      ...row, status: ["pending", "approved"].includes(String(row.status)) && new Date(row.expiryAt).getTime() <= Date.now() ? "expired" : row.status,
    }))) : [];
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
      condition: String(formData.get("condition") ?? "good") as "good" | "damaged" | "missing",
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "pick_failed")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?result=${result.short ? "variance" : "recorded"}`);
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
  async function requestAlternate(formData: FormData) {
    "use server";
    const result = await requestShortPickAlternate(await createPageResolver(), {
      pickListId, allocationId: String(formData.get("allocationId") ?? ""),
      alternatePalletLocationAllocationId: String(formData.get("alternateAllocationId") ?? ""),
      reason: String(formData.get("reason") ?? ""), idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "unable_to_request_alternate_pick")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?result=alternate-requested&request=${encodeURIComponent(result.requestNumber)}`);
  }
  async function applyAlternate(formData: FormData) {
    "use server";
    const result = await applyApprovedShortPickAlternate(await createPageResolver(), {
      pickListId, allocationId: String(formData.get("allocationId") ?? ""), approvalRequestId: String(formData.get("approvalRequestId") ?? ""),
    });
    if (!result.ok) redirect(`/pick-lists/${pickListId}/pick-work?error=${encodeURIComponent(result.errors[0] ?? "unable_to_apply_alternate_pick")}`);
    redirect(`/pick-lists/${pickListId}/pick-work?result=alternate-applied`);
  }

  const resultMessage = query?.result === "recorded"
    ? "Picked quantity saved. Continue with any remaining location stops."
    : query?.result === "variance"
      ? "The observed quantity was saved with a variance. Dispatch remains blocked until a supervisor resolves it."
      : query?.result === "alternate-requested"
        ? `Alternate-source request ${query.request ?? ""} is waiting for supervisor review. Dispatch remains blocked.`
        : query?.result === "alternate-applied"
          ? "The approved alternate quantity is reserved. Pick it at the listed pallet and location before dispatch."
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
  };
  const errorMessage = query?.error ? (errorMessages[query.error] ?? "The picked quantity could not be recorded. Review the allocation and try again.") : null;
  return <PalletPickWorkspace items={plan.items} allocations={plan.allocations} racks={racks} mapLocations={mapLocations} mapAvailable={mapAvailable} paused={Boolean(list.pausedAt)} pauseReason={list.pauseReason} recordPick={recordPick} pause={pause} resume={resume} resultMessage={resultMessage} errorMessage={errorMessage} recoveryCandidates={recoveryCandidates} recoveryRequests={recoveryRequests} requestAlternate={requestAlternate} applyAlternate={applyAlternate} />;
}
