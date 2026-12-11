// RECEIVING_SIMULATION_MODE skips the warehouse-network check for tests/UAT only.
// It must be ignored when NODE_ENV or VERCEL_ENV is production (07 receiving line loop).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ verify: vi.fn(async () => ({ allowed: false })) }));
vi.mock("@/app/(authenticated)/settings/security/actions", () => ({ verifyFloorNetworkAccess: net.verify }));
vi.mock("@/lib/rbac/guard", () => ({
  requirePermission: async () => ({ kind: "authorized", context: { userId: "11111111-1111-4111-8111-111111111111" } }),
}));
vi.mock("@/lib/notifications/quarantine", () => ({ emitQuarantineAlert: vi.fn() }));
vi.mock("@/lib/notifications/low-stock", () => ({ emitLowStockAlerts: vi.fn() }));
vi.mock("@/lib/db/rls-pool", () => ({ rlsPool: { connect: async () => { throw new Error("no database in this test"); } } }));
vi.mock("@/lib/auth/get-authenticated-session", () => ({ getAuthenticatedSession: async () => null }));

const IDS = { wrrId: "22222222-2222-4222-8222-222222222222", wrrItemId: "33333333-3333-4333-8333-333333333333" };
const resolver = { getContext: async () => ({ kind: "authorized", context: {} }) } as never;
// An unauthenticated session means the action stops with "forbidden" right AFTER the network check,
// so no database is needed to see whether the check ran.
const deps = { getAuthenticatedSession: async () => null, pool: { connect: async () => { throw new Error("unreachable"); } } } as never;

async function run(env: Record<string, string | undefined>) {
  vi.resetModules();
  net.verify.mockClear();
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) vi.stubEnv(k, "");
    else vi.stubEnv(k, v);
  }
  const mod = await import("../receiving-loop");
  const res = await mod.getReceivingLineLoopState(resolver, IDS, deps);
  return { res, checked: net.verify.mock.calls.length };
}

describe("RECEIVING_SIMULATION_MODE", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllEnvs());

  it("without the switch the network check always runs and a blocked network is network_restricted", async () => {
    const { res, checked } = await run({ RECEIVING_SIMULATION_MODE: "", NODE_ENV: "test", VERCEL_ENV: "" });
    expect(checked).toBe(1);
    expect(res).toMatchObject({ ok: false, code: "network_restricted" });
  });

  it("in a non-production environment the switch skips the network check", async () => {
    const { res, checked } = await run({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "test", VERCEL_ENV: "preview" });
    expect(checked).toBe(0);
    expect(res).toMatchObject({ ok: false, code: "forbidden" }); // got past the network check to the (empty) session
  });

  it("is ignored when NODE_ENV is production: the check still runs", async () => {
    const { res, checked } = await run({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "production", VERCEL_ENV: "" });
    expect(checked).toBe(1);
    expect(res).toMatchObject({ ok: false, code: "network_restricted" });
  });

  it("is ignored when VERCEL_ENV is production, whatever NODE_ENV says", async () => {
    const { res, checked } = await run({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "test", VERCEL_ENV: "production" });
    expect(checked).toBe(1);
    expect(res).toMatchObject({ ok: false, code: "network_restricted" });
  });

  it("only the exact value 'true' enables it", async () => {
    for (const v of ["1", "TRUE", "yes", "false"]) {
      const { checked } = await run({ RECEIVING_SIMULATION_MODE: v, NODE_ENV: "test", VERCEL_ENV: "" });
      expect(checked, v).toBe(1);
    }
  });
});
