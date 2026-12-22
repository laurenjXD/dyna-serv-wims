import {
  DEFAULT_DASHBOARD_CONFIGURATION,
  parseDashboardConfiguration,
  type DashboardConfiguration,
} from "./config";

export type PersistedDashboardConfiguration = {
  title: string;
  description: string | null;
  widgets: unknown;
  schemaVersion: number;
  isCustomized: boolean;
  updatedAt: Date | string | null;
};

function revisionKey(value: Date | string | null): string | null {
  if (value === null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

export function isRevisionCurrent(
  persistedRevision: Date | string | null,
  expectedRevision: string | null,
): boolean {
  return revisionKey(persistedRevision) === revisionKey(expectedRevision);
}

export function toEffectiveDashboardConfiguration(
  row: PersistedDashboardConfiguration,
): {
  configuration: DashboardConfiguration;
  isCustomized: boolean;
  updatedAt: Date | string | null;
} {
  // The built-in layout can evolve independently of a user's saved personal
  // layout. A reset/default row should always follow the current product
  // default so stale seeded layouts cannot keep the dashboard out of sync.
  if (!row.isCustomized) {
    return {
      configuration: DEFAULT_DASHBOARD_CONFIGURATION,
      isCustomized: false,
      updatedAt: row.updatedAt,
    };
  }

  const parsed = parseDashboardConfiguration({
    title: row.title,
    description: row.description,
    widgets: row.widgets,
    schemaVersion: row.schemaVersion,
  });

  if (!parsed.success) {
    return {
      configuration: DEFAULT_DASHBOARD_CONFIGURATION,
      isCustomized: false,
      updatedAt: row.updatedAt,
    };
  }

  return {
    configuration: parsed.data,
    isCustomized: row.isCustomized,
    updatedAt: row.updatedAt,
  };
}
