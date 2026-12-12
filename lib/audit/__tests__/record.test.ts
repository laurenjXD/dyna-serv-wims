import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS, buildAuditRecord } from "../record";

describe("audit action catalog parity", () => {
  it("keeps the TypeScript mirror and migration seed identical", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "supabase/migrations/0096_audit_log_classification.sql"),
      "utf8",
    );
    const seededActions = [...migration.matchAll(/\n\s*\('([a-z0-9_]+)', '(?:floor_stock|financial_billing|rbac_admin|security_byod|system_config|unclassified)', '(?:info|warning|critical)'/g)]
      .map((match) => match[1]);

    expect(new Set(seededActions)).toEqual(new Set(Object.keys(AUDIT_ACTIONS)));
    expect(Object.values(AUDIT_ACTIONS)).not.toContainEqual({ module: "unclassified", severity: "info" });
  });
});

describe("buildAuditRecord", () => {
  it("adds the write-time classification without deriving it from entity text", () => {
    expect(buildAuditRecord({
      actorUserId: "00000000-0000-0000-0000-000000000001",
      actorRole: "administrator",
      action: "security_policy_updated",
      entityType: "system_preferences",
      entityId: "00000000-0000-0000-0000-000000000001",
      diffData: { changed: true },
      correlationId: "corr-1",
    })).toMatchObject({
      action: "security_policy_updated",
      auditModule: "system_config",
      auditSeverity: "warning",
      correlationId: "corr-1",
    });
  });
});
