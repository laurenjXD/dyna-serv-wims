"use server";

// Server Actions backing `/settings/general` — Facility, Scanner Engine, and Floor Alert configurations.

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db/client";
import { auditLog, systemSettings } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { withSettingsTimeout } from "@/lib/user-settings/with-timeout";
import { emitLowStockAlerts } from "@/lib/notifications/low-stock";
import { generalSettingsSchema } from "@/lib/user-settings/settings-schemas";
import { toIanaTimeZone } from "@/lib/user-settings/format";
import { DEFAULT_GENERAL_SETTINGS, type GeneralSettingsData } from "@/lib/user-settings/defaults";

function mergeGeneralSettings(value: unknown): GeneralSettingsData {
  const stored = (value && typeof value === "object" ? value : {}) as Partial<GeneralSettingsData>;
  const facility = { ...DEFAULT_GENERAL_SETTINGS.facility, ...(stored.facility ?? {}) };
  return {
    ...DEFAULT_GENERAL_SETTINGS,
    ...stored,
    facility: {
      ...facility,
      // Rows written before the timezone picker became data-driven hold a
      // display label ("Asia/Manila (GMT+8)"). Normalize on read so every
      // consumer sees a real IANA id without needing a data migration.
      timezone: toIanaTimeZone(facility.timezone),
    },
    scanner: {
      ...DEFAULT_GENERAL_SETTINGS.scanner,
      ...(stored.scanner ?? {}),
      symbologies: {
        ...DEFAULT_GENERAL_SETTINGS.scanner.symbologies,
        ...(stored.scanner?.symbologies ?? {}),
      },
    },
    alerts: { ...DEFAULT_GENERAL_SETTINGS.alerts, ...(stored.alerts ?? {}) },
    printTemplate: { ...DEFAULT_GENERAL_SETTINGS.printTemplate, ...(stored.printTemplate ?? {}) },
  };
}

export async function getGeneralSettings(): Promise<{ ok: true; data: GeneralSettingsData } | { ok: false; error: string }> {
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "users.read");
  if (permission.kind !== "authorized") {
    return { ok: false, error: "Access restricted to administrators." };
  }

  const [stored] = await withSettingsTimeout(
    db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, "general")),
    [],
  );
  return { ok: true, data: mergeGeneralSettings(stored?.value) };
}

// `getEffectiveGeneralSettings()` was removed with its last caller. The app
// shell now reads only the three JSON paths it needs through
// lib/user-settings/shell-settings.ts, rather than pulling the whole settings
// row — including a possibly half-megabyte base64 logo — on every navigation
// (specs/00-steering/settings-page-audit-2026-12-11.md findings X7 and G9).
// Document rendering reads its own slice via lib/documents/document-template.ts.

export async function saveGeneralSettings(settings: GeneralSettingsData): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "users.read");
  if (permission.kind !== "authorized") {
    return { ok: false, error: "Access restricted to administrators." };
  }

  const parsed = generalSettingsSchema.safeParse(settings);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Review the highlighted settings and try again." };
  }

  await db.insert(systemSettings).values({ key: "general", value: parsed.data, updatedBy: permission.context.userId }).onConflictDoUpdate({
    target: systemSettings.key,
    set: { value: parsed.data, updatedAt: new Date(), updatedBy: permission.context.userId },
  });

  // Record audit log
  try {
    await db.insert(auditLog).values({
      actorUserId: permission.context.userId,
      actorRole: permission.context.activeRoleKeys[0] ?? "administrator",
      action: "general_settings_updated",
      entityType: "system_preferences",
      entityId: permission.context.userId,
      diffData: {
        companyName: parsed.data.facility.companyName,
        facilityName: parsed.data.facility.facilityName,
        physicalAddress: parsed.data.facility.physicalAddress,
        timezone: parsed.data.facility.timezone,
        dateFormat: parsed.data.facility.dateFormat,
        scannerContinuous: parsed.data.scanner.continuousStream,
        lowStockUnits: parsed.data.alerts.lowStockThresholdUnits,
      },
      correlationId: `GEN-${Date.now()}`,
    });
  } catch {
    // ignore logging failure
  }

  revalidatePath("/settings/general");
  revalidatePath("/");
  await emitLowStockAlerts();
  return { ok: true };
}
