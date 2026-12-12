// `resendInvite` names the event it actually performed.
//
// When the target account's email is already confirmed, this action does not
// re-send an invitation at all: it calls `resetPasswordForEmail`, a genuine
// credential reset against a live account, and the code's own comment calls it
// "the secure credential-reset mechanism". It nevertheless wrote
// `action: "invite_resent"`, so an administrator resetting another user's
// password was permanently recorded as having re-sent an invitation.
//
// That is not a severity mis-grade that a classification column could repair —
// the producer misnamed its own event, so every consumer downstream inherits
// the wrong noun.
//
// Traceability:
//   specs/01-core-data-model/design.md — write-time `audit_log` classification
//     amendment, §F.2, which seeds `admin_password_reset_initiated`
//     (security_byod / warning) and carries it as a named, self-expiring
//     parity-test exception until a producer exists. This test is that
//     producer, so the exception is now due to expire.
//   specs/00-steering/settings-page-audit-2026-12-11.md — finding S9, the
//     same defect reached from the derivation side.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ db: { select: vi.fn(), insert: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/lib/rbac/guard", () => ({ requirePermission: vi.fn() }));
vi.mock("@/lib/auth/page-resolver", () => ({ createPageResolver: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Map()) }));
vi.mock("resend", () => ({ Resend: vi.fn(() => ({ emails: { send: vi.fn() } })) }));

import { resendInvite } from "../actions";
import { db } from "@/lib/db/client";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/rbac/guard";
import { createPageResolver } from "@/lib/auth/page-resolver";

const USER_ID = "22222222-2222-2222-2222-222222222222";

const auditRows: Record<string, unknown>[] = [];
const resetPasswordForEmail = vi.fn();
const inviteUserByEmail = vi.fn();

/** Drizzle's fluent read chain, resolved at `.limit()`. */
function selectReturning(rows: unknown[]) {
  return () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) });
}

function serviceClientFor(emailConfirmedAt: string | null) {
  return {
    auth: {
      admin: {
        getUserById: async () => ({
          data: { user: { email: "staff@example.com", email_confirmed_at: emailConfirmedAt, user_metadata: {} } },
          error: null,
        }),
        inviteUserByEmail,
      },
      resetPasswordForEmail,
    },
  };
}

describe("resendInvite audit action naming (01 amendment §F.2)", () => {
  const priorEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    auditRows.length = 0;

    process.env.INVITATION_EMAIL_PROVIDER = "supabase";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
    process.env.DATABASE_URL = "postgres://localhost:5432/test";
    process.env.NEXT_PUBLIC_SITE_URL = "https://wims.example.com";

    resetPasswordForEmail.mockResolvedValue({ error: null });
    inviteUserByEmail.mockResolvedValue({ error: null });

    vi.mocked(createPageResolver).mockResolvedValue({ actorId: "admin-1" } as never);
    vi.mocked(requirePermission).mockResolvedValue({
      kind: "authorized",
      context: { userId: "admin-1", activeRoleKeys: ["administrator"] },
    } as never);

    vi.mocked(db.select).mockImplementation(
      selectReturning([{ id: USER_ID, displayName: "Staff Member", status: "invited" }]) as never,
    );
    vi.mocked(db.insert).mockReturnValue({
      values: (row: Record<string, unknown>) => {
        auditRows.push(row);
        return { catch: () => Promise.resolve() };
      },
    } as never);
  });

  afterEach(() => {
    process.env = { ...priorEnv };
  });

  it("records a confirmed-email reset as admin_password_reset_initiated, not invite_resent", async () => {
    vi.mocked(createServiceRoleClient).mockReturnValue(serviceClientFor("2026-11-02T08:15:00Z") as never);

    const result = await resendInvite(USER_ID);

    expect(result).toEqual({ ok: true });
    // The credential path was the one taken.
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
    expect(inviteUserByEmail).not.toHaveBeenCalled();

    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      action: "admin_password_reset_initiated",
      entityType: "user_profiles",
      entityId: USER_ID,
    });
    expect(auditRows[0].action).not.toBe("invite_resent");
    expect((auditRows[0].diffData as { credentialReset?: boolean }).credentialReset).toBe(true);
  });

  it("still records an unconfirmed account as invite_resent", async () => {
    vi.mocked(createServiceRoleClient).mockReturnValue(serviceClientFor(null) as never);

    const result = await resendInvite(USER_ID);

    expect(result).toEqual({ ok: true });
    // A real re-invitation: no credential is touched.
    expect(inviteUserByEmail).toHaveBeenCalledTimes(1);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();

    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({ action: "invite_resent" });
    expect((auditRows[0].diffData as { credentialReset?: boolean }).credentialReset).toBe(false);
  });
});
