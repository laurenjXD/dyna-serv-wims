"use server";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { and, eq, gt, sql } from "drizzle-orm";
import type { RequestAuthorizationResolver } from "@/lib/rbac/session";
import { requirePermission } from "@/lib/rbac/guard";
import { withRlsTransaction } from "@/lib/db/rls-transaction";
import type { RlsTransactionDeps } from "@/lib/db/rls-transaction";
import { rlsPool } from "@/lib/db/rls-pool";
import { getAuthenticatedSession } from "@/lib/auth/get-authenticated-session";
import { cycleCountEvents, cycleCountLines, cycleCountSessions } from "@/lib/db/schema/cycle_count";
import { items } from "@/lib/db/schema/items";
import { locations } from "@/lib/db/schema/locations";
import { lotLocationBalances } from "@/lib/db/schema/lot_location_balances";
import { lots } from "@/lib/db/schema/lots";
import { inventoryTransactions } from "@/lib/db/schema/transactions";
import { palletAllocationMovements, palletPickAllocations, pickListLifecycleEvents } from "@/lib/db/schema/pallet-pick-dispatch";
import { pickLists, pickListItems } from "@/lib/db/schema/pick_lists";
import { palletLocationAllocations } from "@/lib/db/schema/pallet_allocations";
import { palletContents } from "@/lib/db/schema/mixed_pallet_receiving";
import { pallets } from "@/lib/db/schema/pallets";
import { inventoryCommitmentLines } from "@/lib/db/schema/commitments";
import { palletEvents } from "@/lib/db/schema/mixed_pallet_receiving";
import { reconcilePickSourceCount } from "@/lib/withdrawal/pick-source-recount";

const defaultRlsDeps: RlsTransactionDeps = { getAuthenticatedSession, pool: rlsPool };

type DbLike = {
  select: (...args: any[]) => any;
  insert: (...args: any[]) => any;
  update: (...args: any[]) => any;
};

type Result = { ok: true; sessionId?: string; countNumber?: string } | { ok: false; reason: string; sessionId?: string };

function countNumber(): string {
  return `CC-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

/** Snapshot exactly one short-pick source pallet. It intentionally does not use
 * createCycleCount(), which snapshots every balance at the location. */
export async function createPickSourceRecount(
  resolver: RequestAuthorizationResolver,
  pickListId: string,
  allocationId: string,
  idempotencyKey: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.create");
  if (perm.kind !== "authorized" || !pickListId || !allocationId || !idempotencyKey) return { ok: false, reason: "forbidden" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [existingByKey] = await db.select({ id: cycleCountSessions.id, countNumber: cycleCountSessions.countNumber })
      .from(cycleCountSessions).where(eq(cycleCountSessions.idempotencyKey, idempotencyKey)).limit(1);
    if (existingByKey) return { ok: true as const, sessionId: existingByKey.id, countNumber: existingByKey.countNumber };

    const [existingOpen] = await db.select({ id: cycleCountSessions.id, countNumber: cycleCountSessions.countNumber })
      .from(cycleCountSessions).where(and(eq(cycleCountSessions.pickAllocationId, allocationId), sql`${cycleCountSessions.status} <> 'posted'`)).limit(1);
    if (existingOpen) return { ok: true as const, sessionId: existingOpen.id, countNumber: existingOpen.countNumber };

    const [source] = await db.select({
      allocationId: palletPickAllocations.id, listId: pickLists.id, listStatus: pickLists.status,
      pausedAt: pickLists.pausedAt, deletedAt: pickLists.deletedAt,
      itemId: palletPickAllocations.itemId, lotId: palletPickAllocations.lotId,
      palletId: palletPickAllocations.sourcePalletId, contentId: palletPickAllocations.palletContentId,
      locationId: palletPickAllocations.sourceLocationId, spq: palletPickAllocations.spqSnapshot,
      status: palletPickAllocations.status,
      locationBalanceId: lotLocationBalances.id, balanceQty: lotLocationBalances.qtyRemaining,
      balanceVersion: lotLocationBalances.version,
      sourceExpectedCartons: sql<number>`GREATEST(0,
        ${palletLocationAllocations.cartonCount}
        - COALESCE((SELECT SUM(m.cartons_removed) FROM public.pallet_allocation_movements m
          WHERE m.pallet_content_id = ${palletLocationAllocations.palletContentId}
            AND m.location_id = ${palletLocationAllocations.locationId}), 0)
        - COALESCE((SELECT SUM(a.cartons_picked) FROM public.pallet_pick_allocations a
          WHERE a.pallet_content_id = ${palletLocationAllocations.palletContentId}
            AND a.source_location_id = ${palletLocationAllocations.locationId}
            AND a.status IN ('picked','short')), 0))`,
      openSiblings: sql<number>`(SELECT COUNT(*)::int FROM public.pallet_pick_allocations a
        WHERE a.pallet_content_id = ${palletPickAllocations.palletContentId}
          AND a.source_location_id = ${palletPickAllocations.sourceLocationId}
          AND a.id <> ${palletPickAllocations.id}
          AND a.status IN ('reserved','short')
          AND a.cartons_reserved - a.cartons_picked - a.cartons_damaged - a.cartons_released > 0)`,
    }).from(palletPickAllocations)
      .innerJoin(pickListItems, eq(pickListItems.id, palletPickAllocations.pickListItemId))
      .innerJoin(pickLists, eq(pickLists.id, pickListItems.pickListId))
      .innerJoin(pallets, eq(pallets.id, palletPickAllocations.sourcePalletId))
      .innerJoin(palletContents, eq(palletContents.id, palletPickAllocations.palletContentId))
      .innerJoin(palletLocationAllocations, and(
        eq(palletLocationAllocations.palletUuid, palletPickAllocations.sourcePalletId),
        eq(palletLocationAllocations.palletContentId, palletPickAllocations.palletContentId),
        eq(palletLocationAllocations.locationId, palletPickAllocations.sourceLocationId),
      ))
      .innerJoin(lotLocationBalances, and(eq(lotLocationBalances.lotId, palletPickAllocations.lotId), eq(lotLocationBalances.locationId, palletPickAllocations.sourceLocationId)))
      .where(and(eq(pickLists.id, pickListId), eq(palletPickAllocations.id, allocationId)))
      .limit(1).for("update", { of: palletPickAllocations });
    if (!source) return { ok: false as const, reason: "allocation_not_found" };
    if (source.deletedAt || source.listStatus !== "allocated") return { ok: false as const, reason: "pick_list_not_open" };
    if (source.status !== "short") return { ok: false as const, reason: "short_pick_required" };
    if (Number(source.openSiblings) > 0) return { ok: false as const, reason: "source_has_other_open_reservations" };
    if (!Number.isSafeInteger(Number(source.sourceExpectedCartons)) || Number(source.sourceExpectedCartons) < 0) return { ok: false as const, reason: "source_snapshot_invalid" };

    const [session] = await db.insert(cycleCountSessions).values({
      countNumber: countNumber(), locationId: source.locationId, pickListId, pickAllocationId: allocationId,
      createdByUserId: perm.context.userId, idempotencyKey,
    }).returning({ id: cycleCountSessions.id, countNumber: cycleCountSessions.countNumber });
    await db.insert(cycleCountLines).values({
      sessionId: session.id, balanceId: source.locationBalanceId, sourcePalletId: source.palletId,
      itemId: source.itemId, lotId: source.lotId, locationId: source.locationId,
      systemQty: Number(source.sourceExpectedCartons) * Number(source.spq), balanceVersion: Number(source.balanceVersion),
    });
    await db.insert(pickListLifecycleEvents).values({
      pickListId, eventType: "source_recount_started", phase: "source_pallet_pick",
      progress: { allocationId, cycleCountSessionId: session.id, palletId: source.palletId,
        locationId: source.locationId, expectedCartons: Number(source.sourceExpectedCartons) },
      actorUserId: perm.context.userId,
    });
    return { ok: true as const, sessionId: session.id, countNumber: session.countNumber };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function createCycleCount(
  resolver: RequestAuthorizationResolver,
  locationId: string,
  idempotencyKey: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.create");
  if (perm.kind !== "authorized" || !locationId || !idempotencyKey) return { ok: false, reason: "forbidden" };

  const userId = perm.context.userId;
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const existing = await db.select({ id: cycleCountSessions.id, countNumber: cycleCountSessions.countNumber })
      .from(cycleCountSessions).where(eq(cycleCountSessions.idempotencyKey, idempotencyKey)).limit(1);
    if (existing[0]) return { ok: true as const, sessionId: existing[0].id, countNumber: existing[0].countNumber };

    const location = await db.select({ id: locations.id }).from(locations)
      .where(and(eq(locations.id, locationId), eq(locations.isActive, true))).limit(1);
    if (!location[0]) return { ok: false as const, reason: "location_not_found" };

    const stockRows = await db.select({
      balanceId: lotLocationBalances.id,
      itemId: items.id,
      lotId: lots.id,
      locationId: locations.id,
      systemQty: lotLocationBalances.qtyRemaining,
      balanceVersion: lotLocationBalances.version,
    }).from(lotLocationBalances)
      .innerJoin(lots, eq(lots.id, lotLocationBalances.lotId))
      .innerJoin(items, eq(items.id, lots.itemId))
      .innerJoin(locations, eq(locations.id, lotLocationBalances.locationId))
      .where(and(eq(lotLocationBalances.locationId, locationId), gt(lotLocationBalances.qtyRemaining, 0)));
    if (stockRows.length === 0) return { ok: false as const, reason: "no_stock_at_location" };

    const [session] = await db.insert(cycleCountSessions).values({
      countNumber: countNumber(), locationId, createdByUserId: userId, idempotencyKey,
    }).returning({ id: cycleCountSessions.id, countNumber: cycleCountSessions.countNumber });
    await db.insert(cycleCountLines).values(stockRows.map((row: any) => ({
      sessionId: session.id,
      balanceId: row.balanceId,
      itemId: row.itemId,
      lotId: row.lotId,
      locationId: row.locationId,
      systemQty: Number(row.systemQty),
      balanceVersion: Number(row.balanceVersion),
    })));
    return { ok: true as const, sessionId: session.id, countNumber: session.countNumber };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function recordCycleCount(
  resolver: RequestAuthorizationResolver,
  sessionId: string,
  lineId: string,
  countedQty: number,
  note?: string,
  zeroConfirmed = false,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.count");
  if (perm.kind !== "authorized" || !Number.isInteger(countedQty) || countedQty < 0) return { ok: false, reason: "invalid_count" };
  if (countedQty === 0 && !zeroConfirmed) return { ok: false, reason: "zero_confirmation_required" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status, pickAllocationId: cycleCountSessions.pickAllocationId }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1);
    const [line] = await db.select({ id: cycleCountLines.id, systemQty: cycleCountLines.systemQty }).from(cycleCountLines)
      .where(and(eq(cycleCountLines.id, lineId), eq(cycleCountLines.sessionId, sessionId))).limit(1);
    if (!session || !line) return { ok: false as const, reason: "not_found" };
    if (session.status !== "counting" && session.status !== "rejected") return { ok: false as const, reason: "invalid_status" };
    if (session.pickAllocationId && countedQty > Number(line.systemQty)) return { ok: false as const, reason: "source_recount_surplus_blocked" };
    const variance = countedQty - Number(line.systemQty);
    if (variance > 0 && !note?.trim()) return { ok: false as const, reason: "surplus_explanation_required", sessionId };
    await db.update(cycleCountLines).set({ countedQty, variance, status: "counted", countedByUserId: perm.context.userId, countedAt: new Date(), updatedAt: new Date() })
      .where(eq(cycleCountLines.id, lineId));
    await db.insert(cycleCountEvents).values({ sessionId, lineId, eventType: "counted", countedQty, note: note?.trim() || null, actorUserId: perm.context.userId });
    return { ok: true as const };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function submitCycleCount(resolver: RequestAuthorizationResolver, sessionId: string, missingLinesConfirmed = false, rlsDeps: RlsTransactionDeps = defaultRlsDeps): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.count");
  if (perm.kind !== "authorized") return { ok: false, reason: "forbidden" };
  if (!missingLinesConfirmed) return { ok: false, reason: "missing_lines_confirmation_required", sessionId };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1);
    const openLines = await db.select({ id: cycleCountLines.id }).from(cycleCountLines).where(and(eq(cycleCountLines.sessionId, sessionId), eq(cycleCountLines.status, "uncounted")));
    if (!session) return { ok: false as const, reason: "not_found" };
    if (session.status !== "counting" && session.status !== "rejected" || openLines.length > 0) return { ok: false as const, reason: openLines.length > 0 ? "uncounted_lines" : "invalid_status" };
    await db.update(cycleCountSessions).set({ status: "submitted", submittedByUserId: perm.context.userId, version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() }).where(and(eq(cycleCountSessions.id, sessionId)));
    return { ok: true as const };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function requestCycleCountRecount(
  resolver: RequestAuthorizationResolver,
  sessionId: string,
  lineId: string,
  reason: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.review");
  if (perm.kind !== "authorized" || !reason.trim()) return { ok: false, reason: "recount_reason_required" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1);
    const [line] = await db.select({ id: cycleCountLines.id }).from(cycleCountLines)
      .where(and(eq(cycleCountLines.id, lineId), eq(cycleCountLines.sessionId, sessionId))).limit(1);
    if (!session || !line) return { ok: false as const, reason: "not_found" };
    if (session.status !== "submitted") return { ok: false as const, reason: "invalid_status" };
    await db.update(cycleCountLines).set({ countedQty: null, variance: null, status: "uncounted", countedByUserId: null, countedAt: null, updatedAt: new Date() })
      .where(eq(cycleCountLines.id, lineId));
    await db.update(cycleCountSessions).set({ status: "rejected", rejectionReason: reason.trim().slice(0, 1000), version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() })
      .where(and(eq(cycleCountSessions.id, sessionId), eq(cycleCountSessions.status, "submitted")));
    await db.insert(cycleCountEvents).values({ sessionId, lineId, eventType: "recount_requested", note: reason.trim().slice(0, 1000), actorUserId: perm.context.userId });
    return { ok: true as const, sessionId };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function approveCycleCount(resolver: RequestAuthorizationResolver, sessionId: string, rlsDeps: RlsTransactionDeps = defaultRlsDeps): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.review");
  if (perm.kind !== "authorized") return { ok: false, reason: "forbidden" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status, createdByUserId: cycleCountSessions.createdByUserId }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1);
    if (!session) return { ok: false as const, reason: "not_found" };
    if (session.createdByUserId === perm.context.userId) return { ok: false as const, reason: "self_approval" };
    if (session.status !== "submitted") return { ok: false as const, reason: "invalid_status" };
    await db.update(cycleCountSessions).set({ status: "approved", approvedByUserId: perm.context.userId, version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() }).where(and(eq(cycleCountSessions.id, sessionId), eq(cycleCountSessions.status, "submitted")));
    return { ok: true as const };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function rejectCycleCount(resolver: RequestAuthorizationResolver, sessionId: string, reason: string, rlsDeps: RlsTransactionDeps = defaultRlsDeps): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.review");
  if (perm.kind !== "authorized") return { ok: false, reason: "forbidden" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1);
    if (!session) return { ok: false as const, reason: "not_found" };
    if (session.status !== "submitted") return { ok: false as const, reason: "invalid_status" };
    await db.update(cycleCountSessions).set({ status: "rejected", rejectionReason: reason.trim().slice(0, 1000) || "Recount required.", approvedByUserId: perm.context.userId, version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() }).where(and(eq(cycleCountSessions.id, sessionId), eq(cycleCountSessions.status, "submitted")));
    return { ok: true as const };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

export async function postCycleCount(resolver: RequestAuthorizationResolver, sessionId: string, rlsDeps: RlsTransactionDeps = defaultRlsDeps): Promise<Result> {
  const perm = await requirePermission(resolver, "cycle_count.post");
  if (perm.kind !== "authorized") return { ok: false, reason: "forbidden" };
  const result = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    const [session] = await db.select({ status: cycleCountSessions.status, countNumber: cycleCountSessions.countNumber,
      pickListId: cycleCountSessions.pickListId, pickAllocationId: cycleCountSessions.pickAllocationId,
      createdByUserId: cycleCountSessions.createdByUserId, approvedByUserId: cycleCountSessions.approvedByUserId,
    }).from(cycleCountSessions).where(eq(cycleCountSessions.id, sessionId)).limit(1).for("update");
    const lines = await db.select().from(cycleCountLines).where(eq(cycleCountLines.sessionId, sessionId));
    if (!session) return { ok: false as const, reason: "not_found" };
    if (session.status === "posted") return { ok: true as const };
    if (session.status !== "approved") return { ok: false as const, reason: "invalid_status" };
    if (session.pickAllocationId) {
      if (!session.pickListId || !session.approvedByUserId || session.createdByUserId === session.approvedByUserId)
        return { ok: false as const, reason: "independent_supervisor_required" };
      if (lines.length !== 1 || !lines[0].sourcePalletId || lines[0].status !== "counted" || lines[0].countedQty === null)
        return { ok: false as const, reason: "source_recount_line_invalid" };
      const line: any = lines[0];
      const [allocation] = await db.select({ id: palletPickAllocations.id, status: palletPickAllocations.status,
        cartonsReserved: palletPickAllocations.cartonsReserved, cartonsPicked: palletPickAllocations.cartonsPicked,
        cartonsDamaged: palletPickAllocations.cartonsDamaged, cartonsReleased: palletPickAllocations.cartonsReleased,
        spq: palletPickAllocations.spqSnapshot, palletId: palletPickAllocations.sourcePalletId,
        contentId: palletPickAllocations.palletContentId, locationId: palletPickAllocations.sourceLocationId,
        itemId: palletPickAllocations.itemId, lotId: palletPickAllocations.lotId,
        pickListItemId: palletPickAllocations.pickListItemId,
      }).from(palletPickAllocations).where(and(eq(palletPickAllocations.id, session.pickAllocationId), eq(palletPickAllocations.status, "short"))).limit(1).for("update");
      if (!allocation || allocation.palletId !== line.sourcePalletId || allocation.locationId !== line.locationId || allocation.lotId !== line.lotId || allocation.itemId !== line.itemId)
        return { ok: false as const, reason: "source_recount_target_changed" };
      const actualQty = Number(line.countedQty);
      const spq = Number(allocation.spq);
      const recount = reconcilePickSourceCount({ cartonsReserved: Number(allocation.cartonsReserved), cartonsPicked: Number(allocation.cartonsPicked),
        cartonsReleased: Number(allocation.cartonsReleased), systemUnits: Number(line.systemQty), countedUnits: actualQty, unitsPerCarton: spq });
      if (!recount)
        return { ok: false as const, reason: "source_recount_invalid_quantity" };
      // cartonsReleased already includes damaged cartons isolated to Inspection.
      // Keep unpicked demand separate from physical source stock counted below.
      const { missingCartons, availableCartons } = recount;
      const [balance] = await db.select({ qtyRemaining: lotLocationBalances.qtyRemaining, qtyCommitted: lotLocationBalances.qtyCommitted,
        version: lotLocationBalances.version }).from(lotLocationBalances).where(eq(lotLocationBalances.id, line.balanceId)).limit(1).for("update");
      if (!balance || Number(balance.version) !== Number(line.balanceVersion) || Number(balance.qtyRemaining) - missingCartons * spq < Number(balance.qtyCommitted) - missingCartons * spq)
        return { ok: false as const, reason: "stale_snapshot" };
      const deltaQty = missingCartons * spq;
      if (deltaQty > 0) {
        const [commitment] = await db.select({ id: inventoryCommitmentLines.id, qtyCommitted: inventoryCommitmentLines.qtyCommitted })
          .from(inventoryCommitmentLines).where(and(eq(inventoryCommitmentLines.pickListItemId, allocation.pickListItemId), eq(inventoryCommitmentLines.lotLocationBalanceId, line.balanceId), eq(inventoryCommitmentLines.status, "active"))).limit(1).for("update");
        if (!commitment || Number(commitment.qtyCommitted) < deltaQty) return { ok: false as const, reason: "source_commitment_conflict" };
        const changed = await db.update(lotLocationBalances).set({ qtyRemaining: sql`${lotLocationBalances.qtyRemaining} - ${deltaQty}`,
          qtyCommitted: sql`${lotLocationBalances.qtyCommitted} - ${deltaQty}`, version: sql`${lotLocationBalances.version} + 1`, updatedAt: new Date() })
          .where(and(eq(lotLocationBalances.id, line.balanceId), eq(lotLocationBalances.version, line.balanceVersion), sql`${lotLocationBalances.qtyRemaining} >= ${deltaQty}`, sql`${lotLocationBalances.qtyCommitted} >= ${deltaQty}`))
          .returning({ id: lotLocationBalances.id });
        if (!changed.length) return { ok: false as const, reason: "stale_snapshot" };
        const remains = Number(commitment.qtyCommitted) - deltaQty;
        await db.update(inventoryCommitmentLines).set(remains === 0 ? { status: "released", updatedAt: new Date() } : { qtyCommitted: remains, updatedAt: new Date() }).where(eq(inventoryCommitmentLines.id, commitment.id));
        await db.update(palletPickAllocations).set({ cartonsReleased: sql`${palletPickAllocations.cartonsReleased} + ${missingCartons}`,
          quantityReleased: sql`${palletPickAllocations.quantityReleased} + ${deltaQty}`, cartonsRecountedAvailable: availableCartons,
          cycleCountSessionId: sessionId, updatedAt: new Date() }).where(eq(palletPickAllocations.id, allocation.id));
        await db.insert(palletAllocationMovements).values({ palletPickAllocationId: allocation.id, palletContentId: allocation.contentId,
          palletId: allocation.palletId, pickListId: session.pickListId, locationId: allocation.locationId,
          movementType: "source_reconciliation", cycleCountSessionId: sessionId,
          cartonsRemoved: missingCartons, quantityRemoved: deltaQty, spqSnapshot: spq, actorUserId: perm.context.userId });
        await db.insert(palletEvents).values({ palletId: allocation.palletId, eventType: "source_reconciled",
          eventData: { pickListId: session.pickListId, allocationId: allocation.id, cycleCountSessionId: sessionId, cartonsMissing: missingCartons, quantityMissing: deltaQty }, actorUserId: perm.context.userId });
        const [lot] = await db.select({ flowType: lots.flowType }).from(lots).where(eq(lots.id, allocation.lotId)).limit(1);
        await db.insert(inventoryTransactions).values({ transactionNumber: `${session.countNumber}-0001`, lotId: allocation.lotId, itemId: allocation.itemId,
          movementType: "inventory_reconciliation", fromLocationId: allocation.locationId, qty: deltaQty, flowType: lot.flowType,
          cycleCountSessionId: sessionId, performedByUserId: perm.context.userId });
      } else {
        await db.update(palletPickAllocations).set({ cartonsRecountedAvailable: availableCartons, cycleCountSessionId: sessionId, updatedAt: new Date() }).where(eq(palletPickAllocations.id, allocation.id));
      }
      await db.update(cycleCountLines).set({ status: "posted", updatedAt: new Date() }).where(eq(cycleCountLines.id, line.id));
      await db.update(cycleCountSessions).set({ status: "posted", postedByUserId: perm.context.userId, version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() }).where(and(eq(cycleCountSessions.id, sessionId), eq(cycleCountSessions.status, "approved")));
      await db.insert(pickListLifecycleEvents).values({ pickListId: session.pickListId, eventType: "source_recount_posted", phase: "source_pallet_pick",
        progress: { allocationId: allocation.id, cycleCountSessionId: sessionId, missingCartons, availableCartons }, actorUserId: perm.context.userId });
      return { ok: true as const };
    }
    const balances = await Promise.all(lines.map((line: any) => db.select({ qtyRemaining: lotLocationBalances.qtyRemaining, qtyCommitted: lotLocationBalances.qtyCommitted, version: lotLocationBalances.version }).from(lotLocationBalances).where(eq(lotLocationBalances.id, line.balanceId)).limit(1)));
    for (let i = 0; i < lines.length; i += 1) {
      const line: any = lines[i];
      const balance: any = balances[i][0];
      if (!balance || Number(balance.version) !== Number(line.balanceVersion)) return { ok: false as const, reason: "stale_snapshot" };
      if (Number(line.countedQty) < Number(balance.qtyCommitted)) return { ok: false as const, reason: "below_committed" };
      if (Number(balance.qtyRemaining) + Number(line.variance ?? 0) < Number(balance.qtyCommitted)) return { ok: false as const, reason: "below_committed" };
    }
    for (let i = 0; i < lines.length; i += 1) {
      const line: any = lines[i];
      const variance = Number(line.variance ?? 0);
      const updatedBalance = await db.update(lotLocationBalances).set({ qtyRemaining: sql`${lotLocationBalances.qtyRemaining} + ${variance}`, version: sql`${lotLocationBalances.version} + 1`, updatedAt: new Date() }).where(and(eq(lotLocationBalances.id, line.balanceId), eq(lotLocationBalances.version, line.balanceVersion))).returning({ id: lotLocationBalances.id });
      if (!updatedBalance[0]) return { ok: false as const, reason: "stale_snapshot" };
      if (variance !== 0) {
        const [lot] = await db.select({ flowType: lots.flowType }).from(lots).where(eq(lots.id, line.lotId)).limit(1);
        await db.insert(inventoryTransactions).values({ transactionNumber: `${session.countNumber}-${String(i + 1).padStart(4, "0")}`, lotId: line.lotId, itemId: line.itemId, movementType: "inventory_reconciliation", fromLocationId: variance < 0 ? line.locationId : null, toLocationId: variance > 0 ? line.locationId : null, qty: Math.abs(variance), flowType: lot.flowType, cycleCountSessionId: sessionId, performedByUserId: perm.context.userId });
      }
      await db.update(cycleCountLines).set({ status: "posted", updatedAt: new Date() }).where(eq(cycleCountLines.id, line.id));
    }
    await db.update(cycleCountSessions).set({ status: "posted", postedByUserId: perm.context.userId, version: sql`${cycleCountSessions.version} + 1`, updatedAt: new Date() }).where(and(eq(cycleCountSessions.id, sessionId), eq(cycleCountSessions.status, "approved")));
    return { ok: true as const };
  });
  return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
}

/* eslint-enable @typescript-eslint/no-explicit-any */
