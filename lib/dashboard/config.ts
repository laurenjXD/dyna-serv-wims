import { z } from "zod";

export const DASHBOARD_SCHEMA_VERSION = 1 as const;
export const DESKTOP_GRID_COLUMNS = 12;

const formatSettingsSchema = z.object({
  format: z.string().trim().min(1).max(20).optional(),
  dateRange: z.enum(["today", "7d", "30d", "90d", "month_to_date"]).optional(),
  locationId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
  inventoryModel: z.enum(["vmi", "trading", "supplies", "all"]).optional(),
  recordLimit: z.number().int().min(1).max(50).optional(),
  sortOrder: z.enum(["newest", "oldest", "highest", "lowest"]).optional(),
}).strict();

const announcementSettingsSchema = z.object({
  text: z.string().max(2000).optional(),
}).strict();

const WIDGET_SETTINGS_SCHEMAS = {
  "stock-health": formatSettingsSchema,
  "receiving-volume": formatSettingsSchema,
  "outgoing-volume": formatSettingsSchema,
  "low-stock": formatSettingsSchema,
  "recent-receiving": formatSettingsSchema,
  "recent-outgoing": formatSettingsSchema,
  "location-occupancy": formatSettingsSchema,
  "inventory-model-summary": formatSettingsSchema,
  "movement-trend": formatSettingsSchema,
  "delivery-performance": formatSettingsSchema,
  "pick-list-summary": formatSettingsSchema,
  "recent-activity": formatSettingsSchema,
  "quick-access": z.object({}).strict(),
  announcement: announcementSettingsSchema,
} as const;

export const WIDGET_REGISTRY = {
  "stock-health": {
    key: "stock-health",
    label: "Stock Health Summary",
    formats: ["kpi", "table"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 0, y: 0, w: 12, h: 5 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 6 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["stock-health"],
  },
  "receiving-volume": {
    key: "receiving-volume",
    label: "Receiving Volume",
    formats: ["kpi", "bar", "line"] as const,
    requiredCapabilities: ["receiving.view"] as const,
    defaultLayout: { x: 4, y: 0, w: 4, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 8 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["receiving-volume"],
  },
  "outgoing-volume": {
    key: "outgoing-volume",
    label: "Outgoing Volume",
    formats: ["kpi", "bar", "line"] as const,
    requiredCapabilities: ["pick_list.read"] as const,
    defaultLayout: { x: 8, y: 0, w: 4, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 8 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["outgoing-volume"],
  },
  "low-stock": {
    key: "low-stock",
    label: "Low Stock Items",
    formats: ["kpi", "table"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 0, y: 3, w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    maxSize: { w: 12, h: 10 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["low-stock"],
  },
  "recent-receiving": {
    key: "recent-receiving",
    label: "Recent Receiving",
    formats: ["activity", "table"] as const,
    requiredCapabilities: ["receiving.view"] as const,
    defaultLayout: { x: 4, y: 3, w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["recent-receiving"],
  },
  "recent-outgoing": {
    key: "recent-outgoing",
    label: "Recent Outgoing",
    formats: ["activity", "table"] as const,
    requiredCapabilities: ["pick_list.read"] as const,
    defaultLayout: { x: 8, y: 3, w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["recent-outgoing"],
  },
  "location-occupancy": {
    key: "location-occupancy",
    label: "Location Occupancy",
    formats: ["bar", "donut"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 8, y: 5, w: 4, h: 6 },
    minSize: { w: 4, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["location-occupancy"],
  },
  "inventory-model-summary": {
    key: "inventory-model-summary",
    label: "Inventory Model Summary",
    formats: ["bar", "donut"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 6, y: 7, w: 6, h: 5 },
    minSize: { w: 4, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["inventory-model-summary"],
  },
  "movement-trend": {
    key: "movement-trend",
    label: "Stock Movement Trend",
    formats: ["line", "bar"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 0, y: 5, w: 8, h: 6 },
    minSize: { w: 5, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["movement-trend"],
  },
  "delivery-performance": {
    key: "delivery-performance",
    label: "Delivery Performance & OTIF",
    formats: ["line"] as const,
    requiredCapabilities: ["reporting.read"] as const,
    defaultLayout: { x: 0, y: 12, w: 12, h: 7 },
    minSize: { w: 6, h: 4 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["delivery-performance"],
  },
  "pick-list-summary": {
    key: "pick-list-summary",
    label: "Pick List Summary",
    formats: ["kpi", "table"] as const,
    requiredCapabilities: ["pick_list.read"] as const,
    defaultLayout: { x: 8, y: 12, w: 4, h: 5 },
    minSize: { w: 3, h: 3 },
    maxSize: { w: 12, h: 10 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["pick-list-summary"],
  },
  "recent-activity": {
    key: "recent-activity",
    label: "Recent Activity",
    formats: ["activity"] as const,
    requiredCapabilities: [] as const,
    defaultLayout: { x: 0, y: 19, w: 12, h: 5 },
    minSize: { w: 4, h: 3 },
    maxSize: { w: 12, h: 12 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["recent-activity"],
  },
  "quick-access": {
    key: "quick-access",
    label: "Quick Access",
    formats: ["shortcuts"] as const,
    requiredCapabilities: [] as const,
    defaultLayout: { x: 8, y: 17, w: 4, h: 5 },
    minSize: { w: 3, h: 3 },
    maxSize: { w: 12, h: 8 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS["quick-access"],
  },
  announcement: {
    key: "announcement",
    label: "Announcement / Notes",
    formats: ["text"] as const,
    requiredCapabilities: [] as const,
    defaultLayout: { x: 0, y: 22, w: 12, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 8 },
    settingsSchema: WIDGET_SETTINGS_SCHEMAS.announcement,
  },
} as const;

export type WidgetKey = keyof typeof WIDGET_REGISTRY;

export type DashboardLayout = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type DashboardWidget = {
  instanceId: string;
  widgetKey: WidgetKey;
  displayTitle: string;
  layout: DashboardLayout;
  settings: Record<string, unknown>;
};

export type DashboardConfiguration = {
  title: string;
  description: string | null;
  schemaVersion: typeof DASHBOARD_SCHEMA_VERSION;
  widgets: DashboardWidget[];
};

const widgetKeySchema = z.enum(
  Object.keys(WIDGET_REGISTRY) as [WidgetKey, ...WidgetKey[]],
);

const layoutSchema = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(DESKTOP_GRID_COLUMNS),
  h: z.number().int().min(1).max(24),
});

const widgetSchema = z.object({
  instanceId: z.string().trim().min(1).max(80),
  widgetKey: widgetKeySchema,
  displayTitle: z.string().trim().min(1).max(120),
  layout: layoutSchema,
  settings: z.record(z.string(), z.unknown()).default({}),
});

const configurationSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z
    .union([z.string().trim().max(500), z.null()])
    .transform((value) => (value === "" ? null : value)),
  schemaVersion: z.literal(DASHBOARD_SCHEMA_VERSION),
  widgets: z.array(widgetSchema).min(1).max(24),
});

export const DEFAULT_DASHBOARD_CONFIGURATION: DashboardConfiguration = {
  title: "Operations Dashboard",
  description: null,
  schemaVersion: DASHBOARD_SCHEMA_VERSION,
  widgets: [
    createDefaultWidget("stock-health", "Inventory Health & Operations", "stock-health-1"),
    createDefaultWidget("movement-trend", "Monthly Flow Movement", "movement-trend-1"),
    createDefaultWidget("location-occupancy", "Warehouse Occupancy", "location-occupancy-1"),
    createDefaultWidget("delivery-performance", "Delivery Performance & OTIF", "delivery-performance-1"),
    createDefaultWidget("recent-activity", "Recent Activity", "recent-activity-1"),
  ],
};

function createDefaultWidget(
  widgetKey: WidgetKey,
  displayTitle: string,
  instanceId: string,
): DashboardWidget {
  return {
    instanceId,
    widgetKey,
    displayTitle,
    layout: { ...WIDGET_REGISTRY[widgetKey].defaultLayout },
    settings: {},
  };
}

export type LayoutValidation =
  | { ok: true }
  | { ok: false; reason: "overlap" | "duplicate_instance" | "off_grid" };

function overlaps(a: DashboardLayout, b: DashboardLayout): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function validateLayout(widgets: DashboardWidget[]): LayoutValidation {
  const instanceIds = new Set<string>();
  for (const widget of widgets) {
    if (instanceIds.has(widget.instanceId)) {
      return { ok: false, reason: "duplicate_instance" };
    }
    instanceIds.add(widget.instanceId);
    if (widget.layout.x + widget.layout.w > DESKTOP_GRID_COLUMNS) {
      return { ok: false, reason: "off_grid" };
    }
    const definition = WIDGET_REGISTRY[widget.widgetKey];
    if (
      widget.layout.w < definition.minSize.w ||
      widget.layout.h < definition.minSize.h ||
      widget.layout.w > definition.maxSize.w ||
      widget.layout.h > definition.maxSize.h
    ) {
      return { ok: false, reason: "off_grid" };
    }
  }

  for (let index = 0; index < widgets.length; index += 1) {
    for (let next = index + 1; next < widgets.length; next += 1) {
      if (overlaps(widgets[index].layout, widgets[next].layout)) {
        return { ok: false, reason: "overlap" };
      }
    }
  }

  return { ok: true };
}

export function parseDashboardConfiguration(
  input: unknown,
){
  const parsed = configurationSchema.safeParse(input);
  if (!parsed.success) return parsed;

  const layoutResult = validateLayout(parsed.data.widgets);
  if (!layoutResult.ok) {
    return {
      success: false as const,
      error: new z.ZodError([
        {
          code: "custom",
          path: ["widgets"],
          message: `Invalid dashboard layout: ${layoutResult.reason}`,
        },
      ]),
    };
  }

  for (const [index, widget] of parsed.data.widgets.entries()) {
    const settingsResult = WIDGET_SETTINGS_SCHEMAS[widget.widgetKey].safeParse(widget.settings);
    if (!settingsResult.success) {
      return {
        success: false as const,
        error: new z.ZodError([
          {
            code: "custom",
            path: ["widgets", index, "settings"],
            message: "Unsupported widget settings",
          },
        ]),
      };
    }
  }

  for (const [index, widget] of parsed.data.widgets.entries()) {
    const selectedFormat = widget.settings.format;
    if (typeof selectedFormat === "string" && !(WIDGET_REGISTRY[widget.widgetKey].formats as readonly string[]).includes(selectedFormat)) {
      return {
        success: false as const,
        error: new z.ZodError([
          {
            code: "custom",
            path: ["widgets", index, "settings", "format"],
            message: "Unsupported widget format",
          },
        ]),
      };
    }
  }

  return { success: true as const, data: parsed.data };
}

export function normalizeDashboardConfiguration(
  input: Omit<DashboardConfiguration, "widgets"> & {
    widgets: Array<Omit<DashboardWidget, "settings"> & { settings?: Record<string, unknown> }>;
  },
): DashboardConfiguration {
  const normalized = {
    ...input,
    description: input.description?.trim() || null,
    widgets: input.widgets.map((widget) => ({
      ...widget,
      displayTitle: widget.displayTitle.trim(),
      settings: widget.settings ?? {},
    })),
  };
  const parsed = parseDashboardConfiguration(normalized);
  if (!parsed.success) {
    throw new Error("Invalid dashboard configuration");
  }
  return parsed.data;
}
