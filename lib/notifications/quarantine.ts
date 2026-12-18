import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { systemSettings } from "@/lib/db/schema/system_settings";
import { notifyGlobalCapabilityAudience } from "@/lib/notifications/capability-audience";

/** Emits an in-app inspection notice for current inspection.resolve holders. */
export async function emitQuarantineAlert(
  sourceRefId: string,
  _wrrNumber: string,
  actorUserId?: string,
  flowType: "vmi" | "trading" | "supplies" | null = null,
): Promise<number> {
  try {
    const [settingsRow] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, "general"));
    const settings = settingsRow?.value as { alerts?: { qcQuarantineAlerts?: boolean } } | undefined;
    if (settings?.alerts?.qcQuarantineAlerts === false) return 0;

    return await notifyGlobalCapabilityAudience({
      capability: { resource: "inspection", action: "resolve" },
      category: "quarantine",
      title: "Inspection review needed",
      body: "A quarantined receiving line requires disposition. Open Master Inventory to review current work.",
      sourceType: "inventory",
      sourceId: sourceRefId,
      flowType,
      excludeUserId: actorUserId,
    });
  } catch (error) {
    console.error("[notifications] quarantine alert failed", error);
    return 0;
  }
}
