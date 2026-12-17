import { NextResponse } from "next/server";
import { admitOfflineOperation, type OfflineOperationType } from "@/lib/offline";

export const dynamic = "force-dynamic";

type SyncRequest = {
  outbox_id?: unknown;
  client_id?: unknown;
  action_type?: unknown;
  version?: unknown;
  payload?: unknown;
  captured_by_user_id?: unknown;
};

function response(outcome: "rejected", detail: unknown, status: number) {
  return NextResponse.json({ outcome, detail }, { status, headers: { "cache-control": "no-store" } });
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Pallet receiving, picking, and dispatch are online-only. This endpoint keeps
 * explicit rejection behavior for old queued scan envelopes and fails closed
 * for any operation without a configured server replay contract.
 */
export async function POST(request: Request) {
  let body: SyncRequest;
  try {
    body = await request.json() as SyncRequest;
  } catch {
    return response("rejected", { reason: "invalid_json" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return response("rejected", { reason: "invalid_envelope" }, 400);
  }

  const operationId = text(body.outbox_id) ?? text(body.client_id);
  const capturedByUserId = text(body.captured_by_user_id);
  const actionType = text(body.action_type) as OfflineOperationType | null;
  if (!operationId || !capturedByUserId || !actionType) {
    return response("rejected", { reason: "invalid_envelope" }, 400);
  }

  const admission = admitOfflineOperation({
    id: operationId,
    capturedByUserId,
    actionType,
    version: typeof body.version === "number" ? body.version : undefined,
    payload: body.payload,
  });
  if (!admission.ok) return response("rejected", { reason: admission.code }, 422);

  if (actionType === "inspection_observation") {
    return response("rejected", { reason: "inspection_sync_not_configured" }, 422);
  }

  // Keep newly added queue actions disabled until their authorized, idempotent
  // server replay contract has been implemented and verified.
  return response("rejected", { reason: "offline_sync_not_supported" }, 422);
}
