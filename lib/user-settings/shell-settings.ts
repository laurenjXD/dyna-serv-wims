// One narrow, request-cached read of the settings the app shell needs on every
// page.
//
// `app/(authenticated)/layout.tsx` runs under `force-dynamic` and used to call
// `getEffectiveGeneralSettings()` and `getEffectiveSecuritySettings()` back to
// back — two round trips per navigation, app-wide
// (specs/00-steering/settings-page-audit-2026-12-11.md finding X7). Worse,
// both pulled the entire settings row, including `printTemplate.logoUrl`,
// which may hold a base64 data URL of up to half a megabyte (finding G9), none
// of which the shell uses.
//
// This selects only the three JSON paths the shell actually consumes, for both
// keys, in a single statement, and `cache()` dedupes it within a request.

import { cache } from "react";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { withSettingsTimeout } from "@/lib/user-settings/with-timeout";
import { DEFAULT_GENERAL_SETTINGS, DEFAULT_SECURITY_SETTINGS } from "@/lib/user-settings/defaults";
import { toIanaTimeZone, type DateFormat, type TimeClockFormat } from "@/lib/user-settings/format";
import type { ScannerSettings } from "@/components/barcode/ScannerSettingsProvider";

export interface ShellSettings {
  format: {
    timezone: string;
    dateFormat: DateFormat;
    timeClockFormat: TimeClockFormat;
  };
  scanner: ScannerSettings;
  sessionConfig: {
    mobileIdleTimeoutMinutes: number;
    desktopIdleTimeoutMinutes: number;
  };
}

const FALLBACK: ShellSettings = {
  format: {
    timezone: DEFAULT_GENERAL_SETTINGS.facility.timezone,
    dateFormat: DEFAULT_GENERAL_SETTINGS.facility.dateFormat,
    timeClockFormat: DEFAULT_GENERAL_SETTINGS.facility.timeClockFormat,
  },
  scanner: DEFAULT_GENERAL_SETTINGS.scanner,
  sessionConfig: DEFAULT_SECURITY_SETTINGS.sessionConfig,
};

interface ShellSettingsRow {
  key: string;
  facility: Partial<ShellSettings["format"]> | null;
  scanner: Partial<ScannerSettings> | null;
  session_config: Partial<ShellSettings["sessionConfig"]> | null;
}

/**
 * The facility date/time preferences, for server components and route handlers.
 *
 * Shares `getShellSettings`' request cache, so a server page that formats dates
 * adds no query of its own — the shell has already loaded this for the render.
 * Client components use `useFormatSettings()` instead.
 */
export async function getFormatPreferences(): Promise<ShellSettings["format"]> {
  return (await getShellSettings()).format;
}

export const getShellSettings = cache(async (): Promise<ShellSettings> => {
  try {
    const rows = (await withSettingsTimeout(
      db.execute(sql`
        SELECT key,
               value -> 'facility'      AS facility,
               value -> 'scanner'       AS scanner,
               value -> 'sessionConfig' AS session_config
          FROM system_settings
         WHERE key IN ('general', 'security');
      `) as unknown as Promise<ShellSettingsRow[]>,
      [] as ShellSettingsRow[],
    )) as ShellSettingsRow[];

    const general = rows.find((row) => row.key === "general");
    const security = rows.find((row) => row.key === "security");

    return {
      format: {
        // Legacy rows hold a display label such as "Asia/Manila (GMT+8)".
        timezone: toIanaTimeZone(general?.facility?.timezone ?? FALLBACK.format.timezone),
        dateFormat: general?.facility?.dateFormat ?? FALLBACK.format.dateFormat,
        timeClockFormat: general?.facility?.timeClockFormat ?? FALLBACK.format.timeClockFormat,
      },
      scanner: {
        ...FALLBACK.scanner,
        ...(general?.scanner ?? {}),
        symbologies: {
          ...FALLBACK.scanner.symbologies,
          ...(general?.scanner?.symbologies ?? {}),
        },
      },
      sessionConfig: {
        ...FALLBACK.sessionConfig,
        ...(security?.session_config ?? {}),
      },
    };
  } catch {
    // The shell must still render if the settings store is briefly unreachable.
    return FALLBACK;
  }
});
