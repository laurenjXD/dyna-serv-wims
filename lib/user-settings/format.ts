// Settings-driven date/time formatting.
//
// Traceability: specs/21-user-profile-and-settings/design.md §5 ("Timezone
// display", "Language/locale") and the Settings > General facility block
// (`facility.timezone`, `facility.dateFormat`, `facility.timeClockFormat`).
//
// Before this module those three settings were persisted and read by nothing
// — see specs/00-steering/settings-page-audit-2026-12-11.md findings G1-G3.
// Everything here is pure: no React, no DB, no `Intl` default-locale
// dependence, so it is testable without jsdom and safe on both the server and
// the client. `FormatSettingsProvider` binds these to the live settings for
// client components; server code calls them directly with the facility block.

export type DateFormat = "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";
export type TimeClockFormat = "12h" | "24h";

export interface FormatPreferences {
  /** IANA zone, or a legacy display string such as "Asia/Manila (GMT+8)". */
  timezone: string;
  dateFormat: DateFormat;
  timeClockFormat: TimeClockFormat;
}

export const DEFAULT_FORMAT_PREFERENCES: FormatPreferences = {
  timezone: "Asia/Manila",
  dateFormat: "YYYY-MM-DD",
  timeClockFormat: "12h",
};

/**
 * Settings written before the timezone picker became data-driven stored a
 * display label ("Asia/Manila (GMT+8)", "Coordinated Universal Time (UTC)")
 * rather than an IANA id. Strip the decoration and fall back to the default
 * when the result is not a zone this runtime recognizes, so one bad stored
 * value can never throw inside a render.
 */
export function toIanaTimeZone(value: string | undefined | null): string {
  const candidate = (value ?? "").split("(")[0].trim();
  if (!candidate) return DEFAULT_FORMAT_PREFERENCES.timezone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_FORMAT_PREFERENCES.timezone;
  }
}

function toDate(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Extracts numeric parts in the target zone without string-parsing a locale. */
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  // `hour12: false` yields "24" for midnight in some runtimes; normalize.
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour,
    minute: get("minute"),
    second: get("second"),
  };
}

/** Formats a date in the configured zone using the configured pattern. */
export function formatDate(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";

  const { year, month, day } = zonedParts(date, toIanaTimeZone(preferences.timezone));
  switch (preferences.dateFormat) {
    case "DD/MM/YYYY":
      return `${day}/${month}/${year}`;
    case "MM/DD/YYYY":
      return `${month}/${day}/${year}`;
    case "YYYY-MM-DD":
    default:
      return `${year}-${month}-${day}`;
  }
}

/** Formats a clock time in the configured zone and 12h/24h preference. */
export function formatTime(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
  options: { seconds?: boolean } = {},
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";

  const { hour, minute, second } = zonedParts(date, toIanaTimeZone(preferences.timezone));
  const tail = options.seconds ? `:${second}` : "";

  if (preferences.timeClockFormat === "24h") {
    return `${hour}:${minute}${tail}`;
  }

  const hour24 = Number(hour);
  const suffix = hour24 < 12 ? "AM" : "PM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, "0")}:${minute}${tail} ${suffix}`;
}

/** Date and time together, e.g. "2026-12-11 02:45 PM". */
export function formatDateTime(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
  options: { seconds?: boolean } = {},
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";
  return `${formatDate(date, preferences)} ${formatTime(date, preferences, options)}`;
}

/**
 * Stable `YYYY-MM-DD` in the configured zone, for grouping keys and date-input
 * values — never for display.
 *
 * Call sites that group transactions "by day" or compare against "today" used
 * `toLocaleDateString("en-CA")`, which is ISO-shaped but resolves in the
 * viewer's own zone. That silently put a 00:30 Manila movement on the previous
 * day for anyone whose browser was set to UTC. This resolves in the warehouse's
 * configured zone, and its output must stay ISO regardless of `dateFormat` so
 * keys and `<input type="date">` values keep working.
 */
export function formatDateKey(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";
  const { year, month, day } = zonedParts(date, toIanaTimeZone(preferences.timezone));
  return `${year}-${month}-${day}`;
}

/**
 * Long, human-readable date for greetings and report headers, e.g.
 * "Monday, 9 March 2026".
 *
 * Day/month order follows the configured `dateFormat` so a warehouse set to
 * MM/DD/YYYY reads "March 9, 2026" instead. The month name is always English:
 * the application has no locale setting, and `21/design.md §5` lists
 * language/locale as a per-user preference that does not exist yet.
 */
export function formatDateLong(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
  options: { weekday?: boolean } = {},
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";

  const timeZone = toIanaTimeZone(preferences.timezone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: options.weekday ? "long" : undefined,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  const day = get("day");
  const month = get("month");
  const year = get("year");
  const body =
    preferences.dateFormat === "MM/DD/YYYY" ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;

  return options.weekday ? `${get("weekday")}, ${body}` : body;
}

/**
 * Compact date for dense tables and chart axes, e.g. "9 Mar 2026".
 * Same ordering rule as formatDateLong.
 */
export function formatDateMedium(
  value: Date | string | number | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
): string {
  if (value === null || value === undefined) return "";
  const date = toDate(value);
  if (!date) return "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: toIanaTimeZone(preferences.timezone),
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  const day = get("day");
  const month = get("month").replace(".", "");
  const year = get("year");
  return preferences.dateFormat === "MM/DD/YYYY" ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;
}

/**
 * Pulls the calendar parts out of a date-only value without any timezone math.
 *
 * Accepts `YYYY-MM-DD` (optionally with a time suffix, which is ignored) and
 * `Date` values that are already anchored to the intended calendar day.
 */
function calendarParts(
  value: Date | string | null | undefined,
): { year: number; month: number; day: number } | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate() };
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/**
 * Formats a value that is a calendar date, not an instant — an expiry date, a
 * manufacture date, the date typed into an `<input type="date">`.
 *
 * Deliberately does no timezone conversion. A lot that expires on 2027-01-01
 * expires on that date everywhere; running it through the facility zone would
 * shift it to 2026-12-31 for any zone behind the stored value and silently
 * change what FEFO and the floor read off the screen. Only the day/month/year
 * *ordering* follows `dateFormat`.
 */
export function formatCalendarDate(
  value: Date | string | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
): string {
  const parts = calendarParts(value);
  if (!parts) return "";
  const year = String(parts.year).padStart(4, "0");
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  switch (preferences.dateFormat) {
    case "DD/MM/YYYY":
      return `${day}/${month}/${year}`;
    case "MM/DD/YYYY":
      return `${month}/${day}/${year}`;
    case "YYYY-MM-DD":
    default:
      return `${year}-${month}-${day}`;
  }
}

/** Calendar-date counterpart of formatDateMedium, e.g. "9 Mar 2026". */
export function formatCalendarDateMedium(
  value: Date | string | null | undefined,
  preferences: FormatPreferences = DEFAULT_FORMAT_PREFERENCES,
): string {
  const parts = calendarParts(value);
  if (!parts) return "";
  // UTC anchor + UTC formatting: Intl supplies the month name, never a shift.
  const anchor = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(anchor);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    formatted.find((part) => part.type === type)?.value ?? "";

  const day = get("day");
  const month = get("month").replace(".", "");
  const year = get("year");
  return preferences.dateFormat === "MM/DD/YYYY" ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;
}

/** Human-readable sample used by the settings form to preview a choice. */
export function formatSample(preferences: FormatPreferences): string {
  return formatDateTime(new Date("2026-03-09T14:45:00Z"), preferences);
}
