// Real-Postgres checks for 0091_breakout_inspection_sample_rules.sql.
//
// Requirements covered: specs/23-carton-level-traceability/
//   amendment-inspection-sampling-and-holds.md
//   R-IN-3 sampling from stored stock is a breakout event;
//   R-IN-5 the sampled quantity is quarantined under the case (so a sample
//          needs an open case on the carton's lot; I1: one case per lot segment).
// The "performer must be able to read the carton" rule and the single generic
// rejection are the coordinator's follow-up item 5 (gap analysis S5 existence
// oracle), checked under R-IN-3.
// Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import {
  STAFF_ID,
  attempt,
  hasLiveDb,
  seedAuthUsers,
  seedCapabilityUser,
  seedPalletFixtures,
  type PalletFixtures,
} from "./helpers/real-postgres";
import { applyTarget, newStorageLocation, newUnit, openChain, type Chain } from "./helpers/phase1-followups";

const IP_ONLY = "dddddddd-0091-4000-8000-000000000001"; // inspection.perform + cartons.breakout, cannot read inventory_units
const GENERIC = "inspection sample breakout rejected for this carton (violates the inspection sample rule)";

type Unit = { id: string; carton_id: string; location_id: string };

describe.skipIf(!hasLiveDb)("0091_breakout_inspection_sample_rules (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let onOpenCase: Unit; // lot A: open case
  let noCase: Unit; // lot B: no case
  let passedCase: Unit; // lot item2: passed case only

  const ins = (u: Unit, reason: string, over: Partial<Unit> = {}) => {
    const v = { ...u, ...over };
    return `INSERT INTO carton_breakout_events (inventory_unit_id, carton_id, from_location_id, reason)
      VALUES ('${v.id}', '${v.carton_id}', '${v.location_id}', '${reason}')`;
  };

  /** Run one statement as a user, always rolled back; returns message and SQLSTATE on failure. */
  const run = async (sub: string | null, statement: string) => {
    try {
      await sql.begin(async (tx) => {
        if (sub) {
          await tx.unsafe(`SET LOCAL ROLE authenticated`);
          await tx.unsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub })}', true)`);
        }
        await tx.unsafe(statement);
        throw Object.assign(new Error("__ok__"), { code: "OK" });
      });
    } catch (e) {
      const err = e as Error & { code?: string };
      return err.message === "__ok__" ? { ok: true as const } : { ok: false as const, message: err.message, code: err.code };
    }
    return { ok: true as const };
  };

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_breakout_inspection_sample_rules\.sql$/, "breakout inspection sample rules");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0091', 'Other 0091') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    await seedCapabilityUser(sql, IP_ONLY, "fu_ip_only", [["inspection", "perform"], ["cartons", "breakout"]]);
    fx = await seedPalletFixtures(sql, other.id as string);
    const loc = () => newStorageLocation(sql, "L91");
    onOpenCase = await newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotA, locationId: await loc() });
    noCase = await newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotB, locationId: await loc() });
    passedCase = await newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotItem2, locationId: await loc() });
    const [{ vendor_party_id: vendor }] = await sql`SELECT vendor_party_id FROM wrr_documents WHERE wrr_number = 'WRR-PF-1'`;
    const mkCase = (lot: string, item: string, status: string) => sql`
      INSERT INTO inspection_cases (context_type, source_ref_type, source_ref_id, lot_id, item_id, party_id, flow_type, opened_by, status)
      VALUES ('transfer', 'transfer_line', gen_random_uuid(), ${lot}, ${item}, ${vendor as string}, 'vmi', ${STAFF_ID}, ${status})`;
    await mkCase(fx.lotA, fx.itemId, "open");
    await mkCase(fx.lotItem2, fx.item2Id, "passed");

    await applyTarget(chain);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("R-IN-3/R-IN-5 allowed: an inspector who can read the carton samples it while its lot has an open case", async () => {
    expect(await attempt(sql, "authenticated", ins(onOpenCase, "inspection_sample"), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
  });

  it("R-IN-5 rejected: the carton's lot has no inspection case", async () => {
    expect(await run(STAFF_ID, ins(noCase, "inspection_sample"))).toMatchObject({ ok: false, message: GENERIC });
  });

  it("R-IN-5 rejected: the carton's lot has only a closed (passed) case", async () => {
    expect(await run(STAFF_ID, ins(passedCase, "inspection_sample"))).toMatchObject({ ok: false, message: GENERIC });
  });

  it("R-IN-3 rejected: a performer who cannot read inventory_units, even with an open case", async () => {
    expect(await run(IP_ONLY, ins(onOpenCase, "inspection_sample"))).toMatchObject({ ok: false, message: GENERIC });
  });

  it("R-IN-3 rejected for the superuser connection too: no open case", async () => {
    expect(await run(null, ins(noCase, "inspection_sample"))).toMatchObject({ ok: false, message: GENERIC });
  });

  it("R-IN-3: one message and one SQLSTATE for a missing unit, a hidden unit, a carton mismatch and a lot without an open case", async () => {
    const outcomes = [
      await run(STAFF_ID, ins({ ...onOpenCase, id: "00000000-0000-4000-8000-00000000dead" }, "inspection_sample")),
      await run(IP_ONLY, ins({ ...onOpenCase, id: "00000000-0000-4000-8000-00000000dead" }, "inspection_sample")),
      await run(IP_ONLY, ins(onOpenCase, "inspection_sample")),
      await run(STAFF_ID, ins(onOpenCase, "inspection_sample", { carton_id: "DSGC-CTN-WRONG" })),
      await run(STAFF_ID, ins(noCase, "inspection_sample")),
    ];
    for (const o of outcomes) expect(o).toEqual({ ok: false, message: GENERIC, code: "23514" });
  });

  it("R-IN-3: other reasons are unchanged - a pick breakout needs no case, and keeps the 0081 mismatch message", async () => {
    expect(await attempt(sql, "authenticated", ins(noCase, "pick"), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
    const r = await run(STAFF_ID, ins(noCase, "pick", { carton_id: "DSGC-CTN-WRONG" }));
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/must match the unit \(violates the breakout event rule\)/) });
  });
});
