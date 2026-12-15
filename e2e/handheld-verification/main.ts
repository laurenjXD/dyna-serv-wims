// Test-only bridge to the real browser outbox. No credentials or server writes.
import { queueOfflineObservation } from "@/lib/offline/capture";
import { listOfflineEntries } from "@/lib/offline/storage";
import { replayStoredOfflineEntries } from "@/lib/offline/sync";
import { submitOfflineEntry } from "@/lib/offline/client";
import type { OfflineOperationType } from "@/lib/offline/index";

const handheldAudit = {
  queue: (capturedByUserId: string, actionType: OfflineOperationType, payload: Record<string, unknown>) =>
    queueOfflineObservation({ capturedByUserId, actionType, payload }),
  list: listOfflineEntries,
  replay: (actor: string) => replayStoredOfflineEntries(actor, submitOfflineEntry),
};

declare global {
  interface Window { handheldAudit: typeof handheldAudit }
}

window.handheldAudit = handheldAudit;
