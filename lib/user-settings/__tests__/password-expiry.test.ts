import { describe, expect, it } from "vitest";
import { evaluatePasswordExpiry, PASSWORD_EXPIRY_WARNING_DAYS } from "../password-expiry";

const NOW = new Date("2026-12-11T00:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

describe("evaluatePasswordExpiry", () => {
  it("treats a never-recorded password as not expired", () => {
    // Guards the lockout hazard: every account predating migration 0083 has a
    // NULL password_changed_at, including the last administrator.
    expect(evaluatePasswordExpiry(null, 90, NOW)).toEqual({
      expired: false,
      expiringSoon: false,
      daysRemaining: null,
    });
    expect(evaluatePasswordExpiry(undefined, 90, NOW).expired).toBe(false);
  });

  it("treats 'Never Expire' (0 days) as not expired however old the password is", () => {
    expect(evaluatePasswordExpiry(daysAgo(5000), 0, NOW)).toEqual({
      expired: false,
      expiringSoon: false,
      daysRemaining: null,
    });
  });

  it("ignores a negative or non-finite policy value", () => {
    expect(evaluatePasswordExpiry(daysAgo(500), -30, NOW).expired).toBe(false);
    expect(evaluatePasswordExpiry(daysAgo(500), Number.NaN, NOW).expired).toBe(false);
  });

  it("does not expire a password inside the window", () => {
    const status = evaluatePasswordExpiry(daysAgo(30), 90, NOW);
    expect(status.expired).toBe(false);
    expect(status.expiringSoon).toBe(false);
    expect(status.daysRemaining).toBe(60);
  });

  it("expires a password past the window", () => {
    const status = evaluatePasswordExpiry(daysAgo(91), 90, NOW);
    expect(status.expired).toBe(true);
    expect(status.daysRemaining).toBeLessThanOrEqual(0);
  });

  it("expires exactly on the boundary day", () => {
    expect(evaluatePasswordExpiry(daysAgo(90), 90, NOW).expired).toBe(true);
  });

  it("warns inside the warning window without expiring", () => {
    const status = evaluatePasswordExpiry(daysAgo(90 - PASSWORD_EXPIRY_WARNING_DAYS), 90, NOW);
    expect(status.expired).toBe(false);
    expect(status.expiringSoon).toBe(true);
    expect(status.daysRemaining).toBe(PASSWORD_EXPIRY_WARNING_DAYS);
  });

  it("accepts an ISO string as well as a Date", () => {
    expect(evaluatePasswordExpiry(daysAgo(120).toISOString(), 90, NOW).expired).toBe(true);
  });

  it("treats an unparseable timestamp as not expired rather than throwing", () => {
    expect(evaluatePasswordExpiry("never", 90, NOW).expired).toBe(false);
  });
});
