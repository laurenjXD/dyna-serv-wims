import { NextResponse } from "next/server";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { getAuthenticatedSession } from "@/lib/auth/get-authenticated-session";
import { rlsPool } from "@/lib/db/rls-pool";
import { admitOfflineOperation, type OfflineOperationType } from "@/lib/offline";
import { recordInspectionEvidence } from "@/lib/actions/inspection-evidence";
import { replayScan, ReplayCommandRejected, scanCommandFingerprint } from "@/lib/offline/server-replay";

export const dynamic = "force-dynamic";

type SyncRequest = {
  outbox_id?: unknown;
  client_id?: unknown;
  action_type?: unknown;
  version?: unknown;
  payload?: unknown;
  captured_by_user_id?: unknown;
};

function response(outcome: "rejected" | "conflict" | "applied" | "duplicate", detail: unknown, status: number) {
  return NextResponse.json({ outcome, detail }, { status, headers: { "cache-control": "no-store" } });
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Pallet movements are online-only; this replay path persists inspection evidence only. */
export async function POST(request: Request) {
  let body: SyncRequest;
  try { body = await request.json() as SyncRequest; }
  catch { return response("rejected", { reason: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return response("rejected", { reason: "invalid_envelope" }, 400);

  const operationId = text(body.outbox_id) ?? text(body.client_id);
  const capturedByUserId = text(body.captured_by_user_id);
  const actionType = text(body.action_type) as OfflineOperationType | null;
  if (!operationId || !capturedByUserId || !actionType) return response("rejected", { reason: "invalid_envelope" }, 400);
  const admission = admitOfflineOperation({ id: operationId, capturedByUserId, actionType,
    version: typeof body.version === "number" ? body.version : undefined, payload: body.payload });
  if (!admission.ok) return response("rejected", { reason: admission.code }, 422);
  if (actionType !== "inspection_observation") return response("rejected", { reason: "offline_sync_not_supported" }, 422);

  const payload = admission.envelope.payload;
  const inspectionCaseId = text(payload.inspectionCaseId);
  const evidenceType = text(payload.evidenceType);
  const evidencePayload = text(payload.payload);
  const clientCapturedAt = text(payload.capturedAt);
  const clientSequenceId = payload.clientSequenceId;
  if (!inspectionCaseId || !evidencePayload || !clientCapturedAt || typeof clientSequenceId !== "number"
      || !["note", "measurement", "photo"].includes(evidenceType ?? "")) {
    return response("rejected", { reason: "invalid_evidence" }, 422);
  }
  const fingerprint = scanCommandFingerprint(actionType, inspectionCaseId, evidenceType!, evidencePayload);
  try {
    const replay = await replayScan({ getAuthenticatedSession, pool: rlsPool }, {
      actorId: capturedByUserId, operationId, actionType, fingerprint,
    }, async (borrowedDeps) => recordInspectionEvidence(await createPageResolver(), {
      operationId, inspectionCaseId, evidenceType: evidenceType as "note" | "measurement" | "photo", payload: evidencePayload,
      clientCapturedAt, clientSequenceId,
    }, borrowedDeps));
    return response(replay.outcome, replay.detail, 200);
  } catch (error) {
    if (error instanceof ReplayCommandRejected) {
      const reason = error.result.reason ?? error.result.errors?.[0] ?? "evidence_rejected";
      return response(reason === "inspection_case_not_open" ? "conflict" : "rejected", { reason }, reason === "forbidden" ? 403 : 422);
    }
    if (error instanceof Error && error.message === "offline_replay_forbidden") return response("rejected", { reason: error.message }, 403);
    return response("rejected", { reason: "inspection_evidence_replay_failed" }, 500);
  }
}
