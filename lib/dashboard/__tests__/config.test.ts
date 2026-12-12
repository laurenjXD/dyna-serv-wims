import { describe, expect, it } from "vitest";
import {
  DASHBOARD_SCHEMA_VERSION,
  DEFAULT_DASHBOARD_CONFIGURATION,
  WIDGET_REGISTRY,
  normalizeDashboardConfiguration,
  parseDashboardConfiguration,
  validateLayout,
} from "@/lib/dashboard/config";

describe("dashboard configuration contract", () => {
  it("provides a versioned default with unique, non-overlapping widgets", () => {
    expect(DEFAULT_DASHBOARD_CONFIGURATION.schemaVersion).toBe(DASHBOARD_SCHEMA_VERSION);
    expect(DEFAULT_DASHBOARD_CONFIGURATION.widgets.length).toBeGreaterThan(0);
    expect(validateLayout(DEFAULT_DASHBOARD_CONFIGURATION.widgets)).toEqual({ ok: true });
  });

  it("accepts a valid saved configuration and trims user text", () => {
    const parsed = parseDashboardConfiguration({
      title: "  Warehouse Overview  ",
      description: "  Shift notes  ",
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      widgets: [
        {
          instanceId: "stock-1",
          widgetKey: "stock-health",
          displayTitle: "  Stock Health  ",
          layout: { x: 0, y: 0, w: 4, h: 3 },
          settings: {},
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.title).toBe("Warehouse Overview");
    expect(parsed.data.description).toBe("Shift notes");
    expect(parsed.data.widgets[0].displayTitle).toBe("Stock Health");
  });

  it("rejects unknown widgets and out-of-range layout dimensions", () => {
    const parsed = parseDashboardConfiguration({
      title: "Dashboard",
      description: null,
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      widgets: [
        {
          instanceId: "bad-1",
          widgetKey: "made-up-widget",
          displayTitle: "Bad",
          layout: { x: 0, y: 0, w: 99, h: 0 },
          settings: {},
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects overlapping widgets instead of silently saving a broken layout", () => {
    const result = validateLayout([
      {
        instanceId: "a",
        widgetKey: "stock-health",
        displayTitle: "A",
        layout: { x: 0, y: 0, w: 4, h: 3 },
        settings: {},
      },
      {
        instanceId: "b",
        widgetKey: "low-stock",
        displayTitle: "B",
        layout: { x: 2, y: 1, w: 4, h: 3 },
        settings: {},
      },
    ]);

    expect(result).toEqual({ ok: false, reason: "overlap" });
  });

  it("normalizes omitted optional settings and preserves registry-owned widget keys", () => {
    const normalized = normalizeDashboardConfiguration({
      title: "Dashboard",
      description: "",
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      widgets: [
        {
          instanceId: "stock-1",
          widgetKey: "stock-health",
          displayTitle: "Stock Health",
          layout: { x: 0, y: 0, w: 4, h: 3 },
        },
      ],
    });

    expect(normalized.widgets[0].settings).toEqual({});
    expect(WIDGET_REGISTRY["stock-health"]).toBeDefined();
  });

  it("rejects unsupported settings and visualization formats", () => {
    const unsupportedSettings = parseDashboardConfiguration({
      title: "Dashboard",
      description: null,
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      widgets: [{
        instanceId: "stock-1",
        widgetKey: "stock-health",
        displayTitle: "Stock Health",
        layout: { x: 0, y: 0, w: 4, h: 3 },
        settings: { arbitraryQuery: "select * from lots" },
      }],
    });
    const unsupportedFormat = parseDashboardConfiguration({
      title: "Dashboard",
      description: null,
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      widgets: [{
        instanceId: "stock-1",
        widgetKey: "stock-health",
        displayTitle: "Stock Health",
        layout: { x: 0, y: 0, w: 4, h: 3 },
        settings: { format: "raw-sql" },
      }],
    });

    expect(unsupportedSettings.success).toBe(false);
    expect(unsupportedFormat.success).toBe(false);
  });
});
