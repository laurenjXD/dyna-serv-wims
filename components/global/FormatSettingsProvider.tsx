// Makes Settings > General's facility date/time preferences available to client
// components, mirroring the ScannerSettingsProvider pattern already used for
// `general.scanner` in app/(authenticated)/layout.tsx.
//
// The layout already loads the general settings for the scanner provider, so
// this adds no extra query. See specs/00-steering/settings-page-audit-2026-12-11.md
// findings G1-G3 for why this exists: `timezone`, `dateFormat`, and
// `timeClockFormat` were persisted and read by nothing.

"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  DEFAULT_FORMAT_PREFERENCES,
  formatCalendarDate,
  formatCalendarDateMedium,
  formatDate,
  formatDateKey,
  formatDateLong,
  formatDateMedium,
  formatDateTime,
  formatTime,
  type FormatPreferences,
} from "@/lib/user-settings/format";

type DateLike = Date | string | number | null | undefined;
/** Date-only values (expiry, manufacture, `<input type="date">`) — no zone math. */
type CalendarLike = Date | string | null | undefined;

const FormatSettingsContext = createContext<FormatPreferences>(DEFAULT_FORMAT_PREFERENCES);

export function FormatSettingsProvider({
  preferences,
  children,
}: {
  preferences: FormatPreferences;
  children: ReactNode;
}) {
  return (
    <FormatSettingsContext.Provider value={preferences}>{children}</FormatSettingsContext.Provider>
  );
}

/**
 * Returns the live facility preferences plus formatters already bound to them,
 * so call sites read `formatDateTime(value)` without threading settings through
 * props.
 */
export function useFormatSettings() {
  const preferences = useContext(FormatSettingsContext);
  return useMemo(
    () => ({
      preferences,
      formatDate: (value: DateLike) => formatDate(value, preferences),
      formatDateMedium: (value: DateLike) => formatDateMedium(value, preferences),
      /** A calendar date, not an instant — never shifted into the facility zone. */
      formatCalendarDate: (value: CalendarLike) => formatCalendarDate(value, preferences),
      formatCalendarDateMedium: (value: CalendarLike) =>
        formatCalendarDateMedium(value, preferences),
      formatDateLong: (value: DateLike, options?: { weekday?: boolean }) =>
        formatDateLong(value, preferences, options),
      /** ISO `YYYY-MM-DD` in the facility zone — grouping keys and date inputs, not display. */
      formatDateKey: (value: DateLike) => formatDateKey(value, preferences),
      formatTime: (value: DateLike, options?: { seconds?: boolean }) =>
        formatTime(value, preferences, options),
      formatDateTime: (value: DateLike, options?: { seconds?: boolean }) =>
        formatDateTime(value, preferences, options),
    }),
    [preferences],
  );
}
