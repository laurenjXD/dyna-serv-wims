// `audit_log` — specs/01-core-data-model/design.md §1.2
// Immutable, cross-entity accountability record — written server-side only,
// never directly mutated by browser clients.
import { pgEnum, pgTable, uuid, varchar, jsonb, timestamp, index, check, text } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const auditModuleEnum = pgEnum("audit_module", [
  "floor_stock",
  "financial_billing",
  "rbac_admin",
  "security_byod",
  "system_config",
  "unclassified",
]);

export const auditSeverityEnum = pgEnum("audit_severity", ["info", "warning", "critical"]);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: uuid("actor_user_id").notNull(),
  actorRole: varchar("actor_role", { length: 50 }).notNull(), // role snapshot at event time
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 100 }).notNull(),
  entityId: uuid("entity_id").notNull(),
  auditModule: auditModuleEnum("audit_module").notNull(),
  auditSeverity: auditSeverityEnum("audit_severity").notNull(),
  beforeData: jsonb("before_data"),
  afterData: jsonb("after_data"),
  diffData: jsonb("diff_data"),
  // Canonical X-Correlation-Id from 04 §15.3: server-generated or validated UUID v4, max 64 chars.
  correlationId: varchar("correlation_id", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  entityIdx: index("audit_log_entity_idx").on(table.entityType, table.entityId),
  actorIdx: index("audit_log_actor_idx").on(table.actorUserId),
  correlationIdx: index("audit_log_correlation_idx").on(table.correlationId),
  moduleCreatedIdx: index("audit_log_module_created_idx").on(table.auditModule, table.createdAt.desc()),
  severityCreatedIdx: index("audit_log_severity_created_idx").on(table.auditSeverity, table.createdAt.desc()),
  actionTrgmIdx: index("audit_log_action_trgm_idx").using("gin", sql`${table.action} gin_trgm_ops`),
  entityTypeTrgmIdx: index("audit_log_entity_type_trgm_idx").using("gin", sql`${table.entityType} gin_trgm_ops`),
  payloadPresent: check(
    "audit_log_payload_present",
    sql`${table.beforeData} IS NOT NULL OR ${table.afterData} IS NOT NULL OR ${table.diffData} IS NOT NULL`,
  ),
}));

export const auditActionCatalog = pgTable("audit_action_catalog", {
  action: varchar("action", { length: 100 }).primaryKey(),
  auditModule: auditModuleEnum("audit_module").notNull(),
  auditSeverity: auditSeverityEnum("audit_severity").notNull(),
  description: text("description").notNull(),
});
