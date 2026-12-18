import type { OfflineQueueEnvelope } from "./index";
import type { SyncSubmission } from "./sync";
import { decryptInspectionPhoto } from "./storage";

async function uploadQueuedInspectionPhoto(entry: OfflineQueueEnvelope): Promise<SyncSubmission> {
  const photo = await decryptInspectionPhoto(entry.id);
  if (!photo || photo.caseId !== entry.payload.inspectionCaseId) return { outcome: "rejected", response: { reason: "inspection_photo_unavailable" } };
  const form = new FormData();
  form.set("inspectionCaseId", photo.caseId);
  form.set("operationId", entry.id);
  form.set("file", photo.blob, `${entry.id}.photo`);
  try {
    const response = await fetch("/api/sync/inspection-photo", { method: "POST", body: form, cache: "no-store" });
    const body = await response.json() as { detail?: { reason?: string } };
    if (response.ok) return { outcome: "applied" };
    if (response.status === 409) return { outcome: "conflict", response: body.detail };
    if (response.status >= 500) return { outcome: "transient", response: body.detail };
    return { outcome: "rejected", response: body.detail };
  } catch { return { outcome: "transient" }; }
}

export async function submitOfflineEntry(entry: OfflineQueueEnvelope): Promise<SyncSubmission> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { outcome: "transient" };
  if (entry.actionType === "inspection_observation" && entry.payload.evidenceType === "photo") {
    const upload = await uploadQueuedInspectionPhoto(entry);
    if (upload.outcome !== "applied") return upload;
  }
  let response: Response;
  try {
    response = await fetch("/api/sync", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-correlation-id": `offline-${entry.id}`,
      },
      body: JSON.stringify({
        outbox_id: entry.id,
        client_id: entry.id,
        action_type: entry.actionType,
        version: entry.version,
        payload: entry.payload,
        idempotency_key: entry.payload.idempotencyKey ?? entry.id,
        captured_by_user_id: entry.capturedByUserId,
      }),
      cache: "no-store",
    });
  } catch {
    return { outcome: "transient" };
  }

  let body: { outcome?: SyncSubmission["outcome"]; detail?: unknown } = {};
  try {
    body = await response.json() as typeof body;
  } catch {
    return { outcome: response.status >= 500 ? "transient" : "rejected" };
  }
  if (body.outcome === "applied" || body.outcome === "duplicate" || body.outcome === "conflict" || body.outcome === "rejected" || body.outcome === "transient") {
    return { outcome: body.outcome, response: body.detail };
  }
  return { outcome: response.status >= 500 ? "transient" : response.status === 409 ? "conflict" : "rejected" };
}
