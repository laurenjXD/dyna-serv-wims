import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { getAuthenticatedSession } from "@/lib/auth/get-authenticated-session";
import { rlsPool } from "@/lib/db/rls-pool";
import { withRlsTransaction } from "@/lib/db/rls-transaction";
import { inspectionCases, inspectionEvidence } from "@/lib/db/schema/transfers";
import { requirePermission } from "@/lib/rbac/guard";
import { getStorageClient } from "@/lib/supabase/storage";

export const dynamic = "force-dynamic";
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function response(status: number, detail: Record<string, string>) {
  return NextResponse.json({ detail }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  let form: FormData;
  try { form = await request.formData(); }
  catch { return response(400, { reason: "invalid_photo_request" }); }
  const caseId = String(form.get("inspectionCaseId") ?? "");
  const operationId = String(form.get("operationId") ?? "");
  const path = `${caseId}/${operationId}`;
  const file = form.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(caseId) || !/^[0-9a-f-]{36}$/i.test(operationId)
      || !(file instanceof File) || !ALLOWED_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_BYTES) {
    return response(422, { reason: "inspection_photo_invalid" });
  }

  const resolver = await createPageResolver();
  const basePermission = await requirePermission(resolver, "inspection.perform");
  if (basePermission.kind !== "authorized") return response(403, { reason: "forbidden" });

  const checked = await withRlsTransaction({ getAuthenticatedSession, pool: rlsPool }, async (tx) => {
    const db = tx.db as any;
    const path = `${caseId}/${operationId}`;
    const [previous] = await db.select({ id: inspectionEvidence.id })
      .from(inspectionEvidence).where(and(
        eq(inspectionEvidence.inspectionCaseId, caseId),
        eq(inspectionEvidence.payload, path),
        eq(inspectionEvidence.offlineOperationId, operationId),
      )).limit(1);
    if (previous) return { ok: true as const, alreadyRecorded: true };
    const rows = await db.select({ id: inspectionCases.id, status: inspectionCases.status,
      partyId: inspectionCases.partyId, flowType: inspectionCases.flowType })
      .from(inspectionCases).where(eq(inspectionCases.id, caseId)).limit(1)
      .for("update", { of: inspectionCases });
    const caseRow = rows[0];
    if (!caseRow || caseRow.status !== "open") return { ok: false as const, reason: "inspection_case_not_open" };
    const scoped = await requirePermission(resolver, "inspection.perform", {
      partyId: String(caseRow.partyId), flowType: caseRow.flowType,
    });
    if (scoped.kind !== "authorized") return { ok: false as const, reason: "forbidden" };
    return { ok: true as const, alreadyRecorded: false };
  });
  if (checked.kind !== "ok") return response(403, { reason: "forbidden" });
  if (!checked.value.ok) return response(checked.value.reason === "forbidden" ? 403 : 409, { reason: checked.value.reason });
  if (checked.value.alreadyRecorded) return response(200, { path });

  const storage = await getStorageClient();
  const uploaded = await storage.from("inspection-evidence").upload(path, file, {
    upsert: true, contentType: file.type, cacheControl: "3600",
  });
  if (uploaded.error) return response(503, { reason: "inspection_photo_upload_unavailable" });
  return response(200, { path });
}
