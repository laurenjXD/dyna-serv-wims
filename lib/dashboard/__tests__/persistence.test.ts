import { describe, expect, it } from "vitest";
import {
  isRevisionCurrent,
  toEffectiveDashboardConfiguration,
} from "@/lib/dashboard/persistence";
import { DEFAULT_DASHBOARD_CONFIGURATION } from "@/lib/dashboard/config";

describe("dashboard persistence helpers", () => {
  it("matches a missing revision only when no row exists", () => {
    expect(isRevisionCurrent(null, null)).toBe(true);
    expect(isRevisionCurrent("2026-12-10T00:00:00.000Z", null)).toBe(false);
    expect(isRevisionCurrent(null, "2026-12-10T00:00:00.000Z")).toBe(false);
  });

  it("matches equal persisted revisions", () => {
    const revision = "2026-12-10T00:00:00.000Z";
    expect(isRevisionCurrent(revision, revision)).toBe(true);
    expect(isRevisionCurrent("2026-12-10T00:00:00.000Z", "2026-12-10T00:00:01.000Z")).toBe(false);
  });

  it("falls back to the canonical default when a persisted JSON value is invalid", () => {
    const effective = toEffectiveDashboardConfiguration({
      title: "Broken",
      description: null,
      widgets: [{ invalid: true }],
      schemaVersion: 1,
      isCustomized: true,
      updatedAt: new Date("2026-12-10T00:00:00.000Z"),
    });

    expect(effective.configuration).toEqual(DEFAULT_DASHBOARD_CONFIGURATION);
    expect(effective.isCustomized).toBe(false);
  });
});
