"use server";

import { eq } from "drizzle-orm";
import type { RequestAuthorizationResolver } from "@/lib/rbac/session";
import { requirePermission } from "@/lib/rbac/guard";
import { withRlsTransaction, type RlsTransactionDeps } from "@/lib/db/rls-transaction";
import { getAuthenticatedSession } from "@/lib/auth/get-authenticated-session";
import { rlsPool } from "@/lib/db/rls-pool";
import { inspectionCases, inspectionEvidence } from "@/lib/db/schema/transfers";

const defaultDeps: RlsTransactionDeps = { getAuthenticatedSession, pool: rlsPool };
type EvidenceInput = { operationId: string; inspectionCaseId: string; evidenceType: "note" | "measurement" | "photo";
  payload: string; clientCapturedAt: string; clientSequenceId: number };
/* eslint-disable @typescript-eslint/no-explicit-any */
type DbLike = { select: (...args: any[]) => any; insert: (...args: any[]) => any };
/* eslint-enable @typescript-eslint/no-explicit-any */

function validEvidence(input: EvidenceInput): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(input.inspectionCaseId) || !/^[0-9a-f-]{36}$/i.test(input.operationId)
      || !input.payload || input.payload.length > 2048 || !Number.isSafeInteger(input.clientSequenceId) || input.clientSequenceId <= 0) return false;
  const capturedAt = Date.parse(input.clientCapturedAt);
  if (!Number.isFinite(capturedAt) || capturedAt > Date.now() + 5 * 60_000 || capturedAt < Date.now() - 8 * 86400_000) return false;
  if (input.evidenceType === "note") return input.payload.trim().length > 0 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input.payload);
  if (input.evidenceType === "measurement") {
    try {
      const parsed: unknown = JSON.parse(input.payload);
      return Boolean(parsed && typeof parsed === "object" && !Array.isArray(parsed));
    } catch { return false; }
  }
  return input.evidenceType === "photo"
    && input.payload === `${input.inspectionCaseId}/${input.operationId}`;
}

/** Persist evidence only for an open case; this command never changes stock or case status. */
export async function recordInspectionEvidence(
  resolver: RequestAuthorizationResolver,
  input: EvidenceInput,
  deps: RlsTransactionDeps = defaultDeps,
): Promise<{ ok: true; evidenceId: string } | { ok: false; reason: string }> {
  const permission = await requirePermission(resolver, "inspection.perform");
  if (permission.kind !== "authorized") return { ok: false, reason: "forbidden" };
  if (!validEvidence(input)) return { ok: false, reason: "invalid_evidence" };
  try {
    const result = await withRlsTransaction(deps, async (tx) => {
      const db = tx.db as DbLike;
      const [caseRow] = await db.select({ id: inspectionCases.id, status: inspectionCases.status,
        partyId: inspectionCases.partyId, flowType: inspectionCases.flowType })
        .from(inspectionCases).where(eq(inspectionCases.id, input.inspectionCaseId)).limit(1)
        .for("update", { of: inspectionCases });
      if (!caseRow || caseRow.status !== "open") return { ok: false as const, reason: "inspection_case_not_open" };
      const scopedPermission = await requirePermission(resolver, "inspection.perform", {
        partyId: String(caseRow.partyId), flowType: caseRow.flowType,
      });
      if (scopedPermission.kind !== "authorized") return { ok: false as const, reason: "forbidden" };
      const [evidence] = await db.insert(inspectionEvidence).values({
        inspectionCaseId: input.inspectionCaseId, evidenceType: input.evidenceType,
        payload: input.payload, capturedBy: scopedPermission.context.userId, capturedAt: new Date(),
        offlineOperationId: input.operationId, clientCapturedAt: new Date(input.clientCapturedAt),
        clientSequenceId: input.clientSequenceId,
      }).returning({ id: inspectionEvidence.id });
      if (!evidence?.id) return { ok: false as const, reason: "evidence_save_failed" };
      return { ok: true as const, evidenceId: String(evidence.id) };
    });
    return result.kind === "unauthenticated" ? { ok: false, reason: "forbidden" } : result.value;
  } catch {
    return { ok: false, reason: "evidence_save_failed" };
  }
}
