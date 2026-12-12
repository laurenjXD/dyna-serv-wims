import { describe, expect, it } from "vitest";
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
  toIanaTimeZone,
  type FormatPreferences,
} from "../format";

// 2026-03-09T14:45:00Z === 2026-03-09 22:45 in Asia/Manila (UTC+8).
const INSTANT = "2026-03-09T14:45:00Z";
// 2026-03-09T16:05:00Z === 2026-03-10 00:05 in Asia/Manila — crosses the date
// line in the target zone, which is exactly what a UTC-based render gets wrong.
const MIDNIGHT_ROLLOVER = "2026-03-09T16:05:00Z";

const manila = (overrides: Partial<FormatPreferences> = {}): FormatPreferences => ({
  ...DEFAULT_FORMAT_PREFERENCES,
  ...overrides,
});

describe("toIanaTimeZone", () => {
  it("passes through a plain IANA zone", () => {
    expect(toIanaTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  });

  it("strips the legacy display suffix stored by the old picker", () => {
    expect(toIanaTimeZone("Asia/Manila (GMT+8)")).toBe("Asia/Manila");
    expect(toIanaTimeZone("Asia/Tokyo (GMT+9)")).toBe("Asia/Tokyo");
  });

  it("falls back to the default for an unknown or empty zone", () => {
    expect(toIanaTimeZone("Middle/Earth")).toBe("Asia/Manila");
    expect(toIanaTimeZone("")).toBe("Asia/Manila");
    expect(toIanaTimeZone(null)).toBe("Asia/Manila");
    expect(toIanaTimeZone(undefined)).toBe("Asia/Manila");
  });
});

describe("formatDate", () => {
  it("renders each configured pattern", () => {
    expect(formatDate(INSTANT, manila({ dateFormat: "YYYY-MM-DD" }))).toBe("2026-03-09");
    expect(formatDate(INSTANT, manila({ dateFormat: "DD/MM/YYYY" }))).toBe("09/03/2026");
    expect(formatDate(INSTANT, manila({ dateFormat: "MM/DD/YYYY" }))).toBe("03/09/2026");
  });

  it("resolves the calendar date in the configured zone, not UTC", () => {
    expect(formatDate(MIDNIGHT_ROLLOVER, manila())).toBe("2026-03-10");
    expect(formatDate(MIDNIGHT_ROLLOVER, manila({ timezone: "UTC" }))).toBe("2026-03-09");
  });

  it("returns an empty string for a null or unparseable value", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("not a date")).toBe("");
  });
});

describe("formatTime", () => {
  it("renders 24-hour time", () => {
    expect(formatTime(INSTANT, manila({ timeClockFormat: "24h" }))).toBe("22:45");
  });

  it("renders 12-hour time with a meridiem", () => {
    expect(formatTime(INSTANT, manila({ timeClockFormat: "12h" }))).toBe("10:45 PM");
  });

  it("renders midnight as 12 AM rather than 00 AM", () => {
    expect(formatTime(MIDNIGHT_ROLLOVER, manila({ timeClockFormat: "12h" }))).toBe("12:05 AM");
    expect(formatTime(MIDNIGHT_ROLLOVER, manila({ timeClockFormat: "24h" }))).toBe("00:05");
  });

  it("renders noon as 12 PM", () => {
    // 04:00Z === 12:00 Manila.
    expect(formatTime("2026-03-09T04:00:00Z", manila({ timeClockFormat: "12h" }))).toBe("12:00 PM");
  });

  it("includes seconds on request", () => {
    expect(formatTime("2026-03-09T04:00:07Z", manila({ timeClockFormat: "24h" }), { seconds: true })).toBe("12:00:07");
  });
});

describe("formatDateKey", () => {
  it("always returns ISO regardless of the configured display format", () => {
    // Grouping keys and <input type="date"> values must not change shape when
    // an administrator picks a different display format.
    for (const dateFormat of ["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"] as const) {
      expect(formatDateKey(INSTANT, manila({ dateFormat }))).toBe("2026-03-09");
    }
  });

  it("buckets by the configured zone, not the viewer's", () => {
    // The bug this replaces: a 00:05 Manila movement grouped onto the previous
    // day for anyone whose browser was set to UTC.
    expect(formatDateKey(MIDNIGHT_ROLLOVER, manila())).toBe("2026-03-10");
    expect(formatDateKey(MIDNIGHT_ROLLOVER, manila({ timezone: "UTC" }))).toBe("2026-03-09");
  });

  it("returns an empty string for a null value", () => {
    expect(formatDateKey(null)).toBe("");
  });
});

describe("formatDateLong", () => {
  it("orders day and month by the configured format", () => {
    expect(formatDateLong(INSTANT, manila({ dateFormat: "DD/MM/YYYY" }))).toBe("9 March 2026");
    expect(formatDateLong(INSTANT, manila({ dateFormat: "MM/DD/YYYY" }))).toBe("March 9, 2026");
  });

  it("can prefix the weekday", () => {
    expect(formatDateLong(INSTANT, manila({ dateFormat: "DD/MM/YYYY" }), { weekday: true })).toBe(
      "Monday, 9 March 2026",
    );
  });

  it("resolves the day in the configured zone", () => {
    expect(formatDateLong(MIDNIGHT_ROLLOVER, manila({ dateFormat: "DD/MM/YYYY" }))).toBe("10 March 2026");
  });
});

describe("formatDateMedium", () => {
  it("renders a compact date in the configured order", () => {
    expect(formatDateMedium(INSTANT, manila({ dateFormat: "DD/MM/YYYY" }))).toBe("9 Mar 2026");
    expect(formatDateMedium(INSTANT, manila({ dateFormat: "MM/DD/YYYY" }))).toBe("Mar 9, 2026");
  });

  it("returns an empty string for a null value", () => {
    expect(formatDateMedium(null)).toBe("");
  });
});

// Zones either side of UTC, plus UTC itself. A calendar date must survive all
// of them unchanged — that is the entire reason the calendar helpers exist.
const ZONES = [
  "Pacific/Kiritimati", // UTC+14
  "Asia/Manila", // UTC+8
  "UTC",
  "America/New_York", // UTC-5
  "Pacific/Niue", // UTC-11
] as const;

describe("formatCalendarDate", () => {
  it("renders a stored date unchanged in every timezone", () => {
    // A lot that expires on 2027-01-01 expires on that date everywhere. Running
    // it through a zone conversion would read 2026-12-31 for any zone behind the
    // stored value and silently change what FEFO and the floor see.
    for (const timezone of ZONES) {
      expect(formatCalendarDate("2027-01-01", manila({ timezone }))).toBe("2027-01-01");
    }
  });

  it("orders the parts by the configured format without shifting the day", () => {
    expect(formatCalendarDate("2027-01-01", manila({ dateFormat: "DD/MM/YYYY" }))).toBe("01/01/2027");
    expect(formatCalendarDate("2027-01-01", manila({ dateFormat: "MM/DD/YYYY" }))).toBe("01/01/2027");
    expect(formatCalendarDate("2026-03-09", manila({ dateFormat: "DD/MM/YYYY" }))).toBe("09/03/2026");
    expect(formatCalendarDate("2026-03-09", manila({ dateFormat: "MM/DD/YYYY" }))).toBe("03/09/2026");
  });

  it("ignores a time suffix on a date-only column read back as a string", () => {
    for (const timezone of ZONES) {
      expect(formatCalendarDate("2027-01-01T00:00:00.000Z", manila({ timezone }))).toBe("2027-01-01");
    }
  });

  it("reads a Date as the calendar day it already carries", () => {
    // Local-time constructor: the value is already anchored to the intended day.
    expect(formatCalendarDate(new Date(2027, 0, 1))).toBe("2027-01-01");
  });

  it("returns an empty string for a null or unparseable value", () => {
    expect(formatCalendarDate(null)).toBe("");
    expect(formatCalendarDate(undefined)).toBe("");
    expect(formatCalendarDate("not a date")).toBe("");
    expect(formatCalendarDate(new Date("not a date"))).toBe("");
  });
});

describe("formatCalendarDateMedium", () => {
  it("renders a stored date unchanged in every timezone", () => {
    for (const timezone of ZONES) {
      expect(formatCalendarDateMedium("2027-01-01", manila({ timezone }))).toBe("1 Jan 2027");
    }
  });

  it("orders the parts by the configured format", () => {
    expect(formatCalendarDateMedium("2026-03-09", manila({ dateFormat: "DD/MM/YYYY" }))).toBe("9 Mar 2026");
    expect(formatCalendarDateMedium("2026-03-09", manila({ dateFormat: "MM/DD/YYYY" }))).toBe("Mar 9, 2026");
  });

  it("returns an empty string for a null or unparseable value", () => {
    expect(formatCalendarDateMedium(null)).toBe("");
    expect(formatCalendarDateMedium("not a date")).toBe("");
  });
});

describe("calendar helpers vs. instant helpers", () => {
  it("differ exactly where the instant helpers do timezone math", () => {
    // Same literal text, two meanings: an expiry `date` stays put, a
    // `timestamptz` midnight resolves into the facility zone and moves.
    const utcMidnight = "2027-01-01T00:00:00Z";
    expect(formatCalendarDate(utcMidnight, manila())).toBe("2027-01-01");
    expect(formatDate(utcMidnight, manila())).toBe("2027-01-01"); // Manila 08:00
    expect(formatDate(utcMidnight, manila({ timezone: "America/New_York" }))).toBe("2026-12-31");
    expect(formatCalendarDate(utcMidnight, manila({ timezone: "America/New_York" }))).toBe("2027-01-01");
  });
});

describe("formatDateTime", () => {
  it("combines the configured date and time patterns", () => {
    expect(formatDateTime(INSTANT, manila({ dateFormat: "DD/MM/YYYY", timeClockFormat: "24h" }))).toBe("09/03/2026 22:45");
  });

  it("returns an empty string for a null value", () => {
    expect(formatDateTime(null)).toBe("");
  });
});
