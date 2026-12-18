
"use server";
// Approval reviewer server actions — approve and reject.
//
// Traceability:
//   specs/09-approval-queue/requirements.md R4 (Decision recording),
//     R2 (Queue states and transitions), R4.4 (reviewer capability),
//     R4.5 (self-approval prohibition)
//   specs/09-approval-queue/design.md §4 (Policy registry / capability:
//     fifo_override.approve), §5 (State machine and concurrency), §6 (Auth)
//   specs/00-steering/tech.md — RBAC always from session, never client params
//
// Capability required: fifo_override.approve (supervisor, global scope).
// These actions are online-only; excluded from the offline queue per
// design.md §5 and tasks.md Non-negotiable boundaries.

import { eq, and, lte, or, isNull, ne } from "drizzle-orm";
import type { RequestAuthorizationResolver } from "@/lib/rbac/session";
import { requirePermission } from "@/lib/rbac/guard";
import { isExpired } from "@/lib/approval/expiry";
import { checkSelfApproval } from "@/lib/approval/self-approval";
import { notifyPendingApproval } from "@/lib/notifications/approval-pending";
import { transitionRequest } from "@/lib/approval/state-machine";
import type { ApprovalEvent } from "@/lib/approval/state-machine";
import { approvalRequests, approvalDecisions } from "@/lib/db/schema/approvals";
import { withRlsTransaction } from "@/lib/db/rls-transaction";
import type { RlsTransactionDeps } from "@/lib/db/rls-transaction";
import { rlsPool } from "@/lib/db/rls-pool";
import { getAuthenticatedSession } from "@/lib/auth/get-authenticated-session";

const defaultRlsDeps: RlsTransactionDeps = {
  getAuthenticatedSession,
  pool: rlsPool,
};

const FIFO_OVERRIDE_EXPIRY_MS = 24 * 60 * 60 * 1000;

// Minimal structural type that both the real Drizzle db instance and test
// stubs satisfy. Uses named method properties (not an index signature) so that
// PostgresJsDatabase, which has no index signature, is assignable here.
/* eslint-disable @typescript-eslint/no-explicit-any */
type DbLike = {
  select: (...args: any[]) => any;
  insert: (...args: any[]) => any;
  update: (...args: any[]) => any;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type ApprovalActionResult =
  | { ok: true }
  | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Shared guard: checks the resolver has the fifo_override.approve capability.
 * Returns `{ ok: false, error }` when unauthorized/unauthenticated, or
 * `{ ok: true, userId }` when authorized.
 */
async function checkApproveCapability(
  resolver: RequestAuthorizationResolver,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const perm = await requirePermission(resolver, "fifo_override.approve");
  if (perm.kind !== "authorized") {
    return { ok: false, error: "Forbidden" };
  }
  return { ok: true, userId: perm.context.userId };
}

/**
 * Shared logic: load request, validate expiry/self-approval/state-transition,
 * then INSERT a decision row and UPDATE the request status.
 *
 * `event` is 'approve' or 'reject'; `outcome` is the string written to the
 * approval_decisions row so that downstream workflows can act on it.
 */
async function recordDecision(
  db: DbLike,
  requestId: string,
  reviewerUserId: string,
  reason: string,
  event: ApprovalEvent,
  outcome: "approved" | "rejected",
): Promise<ApprovalActionResult> {
  // Load request from DB
  const rows = await db
    .select({
      id: approvalRequests.id,
      status: approvalRequests.status,
      expiryAt: approvalRequests.expiryAt,
      createdAt: approvalRequests.createdAt,
      requesterUserId: approvalRequests.requesterUserId,
    })
    .from(approvalRequests)
    .where(eq(approvalRequests.id, requestId));

  const request = (rows as unknown[])[0] as
    | {
        id: string;
        status: string;
        expiryAt: Date;
        createdAt: Date;
        requesterUserId: string;
      }
    | undefined;

  if (!request) {
    return { ok: false, error: "Not found" };
  }

  // Expiry check — fail-closed (null expiryAt → expired per expiry.ts contract)
  const expiryResult = isExpired({
    createdAt: request.createdAt,
    expiryAt: request.expiryAt,
    now: new Date(),
  });
  if (expiryResult.expired) {
    return { ok: false, error: "Request has expired" };
  }

  // Self-approval prohibition (design.md §5, requirements.md R4.5)
  const selfCheck = checkSelfApproval(reviewerUserId, request.requesterUserId);
  if (selfCheck.blocked) {
    return { ok: false, error: selfCheck.reason };
  }

  // State-machine transition — rejects terminal or invalid transitions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const transition = transitionRequest(request.status as any, event);
  if (!transition.ok) {
    return { ok: false, error: transition.error };
  }

  // INSERT decision row (append-only — no UPDATE path for ordinary sessions)
  await db.insert(approvalDecisions).values({
    requestId,
    reviewerUserId,
    outcome,
    reason,
  });

  // UPDATE request status to the next state
  await db
    .update(approvalRequests)
    .set({ status: transition.nextStatus })
    .where(eq(approvalRequests.id, requestId));

  return { ok: true };
}

// ---------------------------------------------------------------------------
// approveRequest
// ---------------------------------------------------------------------------

/**
 * Records an 'approved' decision on a pending, non-expired, non-self request.
 * Requires fifo_override.approve capability.
 * Inserts an approval_decisions row (outcome='approved') and updates request
 * status to 'approved'.
 */
export async function approveRequest(
  resolver: RequestAuthorizationResolver,
  requestId: string,
  reason: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<ApprovalActionResult> {
  const authResult = await checkApproveCapability(resolver);
  if (!authResult.ok) return authResult;

  const rlsResult = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    return recordDecision(
      db,
      requestId,
      authResult.userId,
      reason,
      "approve",
      "approved",
    );
  });

  if (rlsResult.kind === "unauthenticated") {
    return { ok: false, error: "Forbidden" };
  }
  return rlsResult.value;
}

// ---------------------------------------------------------------------------
// rejectRequest
// ---------------------------------------------------------------------------

/**
 * Records a 'rejected' decision on a pending, non-expired request.
 * Requires fifo_override.approve capability.
 * Inserts an approval_decisions row (outcome='rejected') and updates request
 * status to 'rejected'.
 */
export async function rejectRequest(
  resolver: RequestAuthorizationResolver,
  requestId: string,
  reason: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<ApprovalActionResult> {
  const authResult = await checkApproveCapability(resolver);
  if (!authResult.ok) return authResult;

  const rlsResult = await withRlsTransaction(rlsDeps, async (tx) => {
    const db = tx.db as DbLike;
    return recordDecision(
      db,
      requestId,
      authResult.userId,
      reason,
      "reject",
      "rejected",
    );
  });

  if (rlsResult.kind === "unauthenticated") {
    return { ok: false, error: "Forbidden" };
  }
  return rlsResult.value;
}

import { revalidatePath } from "next/cache";

/** Soft-archives an expired pending approval for audit monitoring. */
export async function archiveExpiredApprovalRequest(
  resolver: RequestAuthorizationResolver,
  requestId: string,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<ApprovalActionResult> {
  try {
    const authResult = await checkApproveCapability(resolver);
    if (!authResult.ok) return authResult;
    const rlsResult = await withRlsTransaction(rlsDeps, async (tx) => {
      const db = tx.db as DbLike;
      const [archived] = await db
        .update(approvalRequests)
        .set({ status: "expired", deletedAt: new Date(), deletedByUserId: authResult.userId })
        .where(and(
          eq(approvalRequests.id, requestId),
          isNull(approvalRequests.deletedAt),
          or(
            eq(approvalRequests.status, "expired"),
            and(eq(approvalRequests.status, "pending"), lte(approvalRequests.expiryAt, new Date())),
          ),
        ))
        .returning({ id: approvalRequests.id });
      if (archived) return { ok: true } as const;
      return { ok: false, error: "Only expired pending requests can be archived." } as const;
    });
    if (rlsResult.kind === "unauthenticated") return { ok: false, error: "Forbidden" };
    revalidatePath("/approvals");
    return rlsResult.value;
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to archive expired approval request.",
    };
  }
}

/** Bulk archives all expired approval requests in the queue. */
export async function archiveAllExpiredApprovals(
  resolver: RequestAuthorizationResolver,
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<ApprovalActionResult & { count?: number }> {
  try {
    const authResult = await checkApproveCapability(resolver);
    if (!authResult.ok) return authResult;
    const rlsResult = await withRlsTransaction(rlsDeps, async (tx) => {
      const db = tx.db as DbLike;
      const rows = await db
        .update(approvalRequests)
        .set({ status: "expired", deletedAt: new Date(), deletedByUserId: authResult.userId })
        .where(and(
          isNull(approvalRequests.deletedAt),
          ne(approvalRequests.requesterUserId, authResult.userId),
          or(
            eq(approvalRequests.status, "expired"),
            and(eq(approvalRequests.status, "pending"), lte(approvalRequests.expiryAt, new Date())),
          ),
        ))
        .returning({ id: approvalRequests.id });
      if (rows.length === 0) {
        return {
          ok: false,
          error: "No expired requests were archived. A requester cannot archive their own request.",
        } as const;
      }
      return { ok: true, count: rows.length } as const;
    });
    if (rlsResult.kind === "unauthenticated") return { ok: false, error: "Forbidden" };
    revalidatePath("/approvals");
    return rlsResult.value;
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to bulk archive expired requests.",
    };
  }
}

/** Creates a new FIFO override approval request. */
export async function createFifoOverrideRequest(
  resolver: RequestAuthorizationResolver,
  input: {
    itemId: string;
    itemCode: string;
    lotId: string;
    lotNumber: string;
    locationId: string;
    locationCode: string;
    requestedQty: number | string;
    reasonCategory: string;
    reasonNote?: string;
    partyId?: string;
  },
  rlsDeps: RlsTransactionDeps = defaultRlsDeps,
): Promise<ApprovalActionResult & { requestId?: string }> {
  try {
    const perm = await requirePermission(resolver, "fifo_override.approve");
    const fallbackPerm = perm.kind !== "authorized" ? await requirePermission(resolver, "pick_list.read") : perm;
    if (fallbackPerm.kind !== "authorized") {
      return { ok: false, error: "You do not have permission to request a FIFO override." };
    }

    const userId = fallbackPerm.context.userId;
    const reasonText = input.reasonNote
      ? `${input.reasonCategory}: ${input.reasonNote}`
      : `${input.reasonCategory} justification for override`;

    const expiryAt = new Date(Date.now() + FIFO_OVERRIDE_EXPIRY_MS); // 24 hours
    const idempotencyKey = `FIFO-${input.itemId}-${input.lotId}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const snapshot = {
      item_id: input.itemId,
      item_code: input.itemCode,
      lot_id: input.lotId,
      lot_number: input.lotNumber,
      location_id: input.locationId,
      location_code: input.locationCode,
      requested_qty: String(input.requestedQty),
      available_qty_at_request: String(input.requestedQty),
      flow_type: "trading" as const,
      actor_user_id: userId,
      reason: input.reasonCategory,
      reason_note: input.reasonNote || undefined,
      allocation_version: 1,
      requested_at: new Date().toISOString(),
    };

    const rlsResult = await withRlsTransaction(rlsDeps, async (tx) => {
      const db = tx.db as DbLike;
      const [inserted] = await db
        .insert(approvalRequests)
        .values({
          idempotencyKey,
          approvalType: "fifo_override",
          requestedAction: "fifo_override_allocation",
          targetResourceType: "lot_location_balances",
          targetResourceId: input.lotId,
          targetSnapshot: snapshot,
          partyId: input.partyId || null,
          requesterUserId: userId,
          reason: reasonText,
          status: "pending",
          expiryAt,
        })
        .returning({ id: approvalRequests.id, requestNumber: approvalRequests.requestNumber });
      return { ok: true, requestId: inserted.id, requestNumber: inserted.requestNumber } as const;
    });

    if (rlsResult.kind === "unauthenticated") return { ok: false, error: "Forbidden" };
    if (rlsResult.value.ok) {
      try {
        await notifyPendingApproval({
          id: rlsResult.value.requestId,
          requestNumber: rlsResult.value.requestNumber,
          requesterUserId: userId,
          partyId: input.partyId || null,
          flowType: snapshot.flow_type,
        });
      } catch (notificationError) {
        // Notification failure must not reverse or misreport the committed
        // approval request. The approval remains visible in its source queue.
        console.error("[notifications] pending approval fan-out failed", notificationError);
      }
    }
    revalidatePath("/approvals");
    return rlsResult.value;
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to create FIFO override request.",
    };
  }
}
