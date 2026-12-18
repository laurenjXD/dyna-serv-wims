import {
  admitOfflineOperation,
  createOfflineOperationId,
  type OfflineOperationType,
  type OfflineQueueEnvelope,
} from "./index";
import { discardEncryptedInspectionPhoto, enqueueOfflineEntry, putEncryptedInspectionPhoto } from "./storage";
import { storage } from "@/lib/storage";

let sequence = 0;

function nextClientSequenceId(): number {
  const key = "wms-offline-client-sequence";
  const previous = Number(storage.session.get(key) ?? 0);
  sequence = Math.max(sequence + 1, Number.isFinite(previous) ? previous + 1 : 1);
  storage.session.set(key, String(sequence));
  return sequence;
}

export async function queueOfflineObservation(input: {
  capturedByUserId: string;
  actionType: OfflineOperationType;
  payload: Record<string, unknown>;
  operationId?: string;
}): Promise<OfflineQueueEnvelope> {
  const id = input.operationId ?? createOfflineOperationId();
  const clientSequenceId = nextClientSequenceId();
  const idempotencyKey = `${input.actionType}:${id}`;
  const admission = admitOfflineOperation({
    id,
    capturedByUserId: input.capturedByUserId,
    actionType: input.actionType,
    payload: {
      ...input.payload,
      clientSequenceId,
      capturedAt: new Date().toISOString(),
      idempotencyKey,
    },
  });
  if (!admission.ok) throw new Error(admission.code);

  const orderingKey = input.actionType === "receiving_scan_observation"
    ? String(input.payload.wrrItemId ?? input.payload.wrrId)
    : input.actionType === "pick_list_scan_observation"
      ? String(input.payload.pickListItemId ?? input.payload.pickListId)
      : String(input.payload.inspectionCaseId);
  await enqueueOfflineEntry(admission.envelope, orderingKey);
  return admission.envelope;
}

const MAX_INSPECTION_PHOTO_BYTES = 5 * 1024 * 1024;
const INSPECTION_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Encrypt a bounded image before persisting it with its evidence operation. */
export async function queueInspectionPhotoEvidence(input: {
  capturedByUserId: string;
  inspectionCaseId: string;
  file: File;
}): Promise<OfflineQueueEnvelope> {
  if (!/^[0-9a-f-]{36}$/i.test(input.inspectionCaseId)) throw new Error("invalid_inspection_case");
  if (!INSPECTION_PHOTO_TYPES.has(input.file.type) || input.file.size <= 0 || input.file.size > MAX_INSPECTION_PHOTO_BYTES) {
    throw new Error("inspection_photo_size_or_type_invalid");
  }
  if (!globalThis.crypto?.subtle) throw new Error("inspection_photo_encryption_unavailable");
  const id = createOfflineOperationId();
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await input.file.arrayBuffer());
  await putEncryptedInspectionPhoto({ id, caseId: input.inspectionCaseId, mimeType: input.file.type,
    size: input.file.size, createdAt: Date.now(), status: "pending", key, iv: iv.buffer, ciphertext });
  try {
    return await queueOfflineObservation({
      capturedByUserId: input.capturedByUserId,
      actionType: "inspection_observation",
      operationId: id,
      payload: { inspectionCaseId: input.inspectionCaseId, evidenceType: "photo",
        payload: `${input.inspectionCaseId}/${id}` },
    });
  } catch (error) {
    await discardEncryptedInspectionPhoto(id);
    throw error;
  }
}
