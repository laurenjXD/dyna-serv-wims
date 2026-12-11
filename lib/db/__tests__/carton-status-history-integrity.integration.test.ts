// Real-Postgres checks for 0089_carton_status_history_integrity.sql.
//
// Requirements covered: specs/23-carton-level-traceability/requirements.md
//   R3  carton lifecycle changes are append-only in an immutable history
//       (a history row cannot be attributed to someone else, or name another
//       carton, location or time);
//   R14 carton history stays consistent with the carton it records (same carton,
//       location; the writer must be able to read the unit; and at commit, per
//       row: the unit's status changed in this transaction, new_status is the
//       unit's final status, previous_status is its status before this
//       transaction changed it).
// Existing writers kept working (R3/R14 regression):
//   - 0076 release_expiry_blocked_pick_list (SECURITY DEFINER, BYPASSRLS owner)
//     is exercised here;
//   - lib/actions/withdrawals.ts commitment is exercised by
//     lib/actions/__tests__/withdrawals.integration.test.ts (full chain); its
//     order (unit update, then history) is also committed here in SQL.
// Commit-time checks are run two ways: real COMMIT (normal deferred mode) and
// SET CONSTRAINTS ... IMMEDIATE inside a rolled-back transaction.
// Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import {
  NOBODY_ID,
  STAFF_ID,
  asUser,
  attempt,
  hasLiveDb,
  seedAuthUsers,
  seedCapabilityUser,
  seedPalletFixtures,
  type PalletFixtures,
} from "./helpers/real-postgres";
import { applyTarget, newStorageLocation, newUnit, openChain, type Chain } from "./helpers/phase1-followups";

const RC_ONLY = "dddddddd-0089-4000-8000-000000000001"; // receiving.confirm only: may insert history (policy) but cannot read inventory_units
const IMMEDIATE = "SET CONSTRAINTS public.carton_status_history_status_matches_unit IMMEDIATE";

describe.skipIf(!hasLiveDb)("0089_carton_status_history_integrity (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let unit: { id: string; carton_id: string; location_id: string };
  let otherLoc: string;
  let legacyHistory: Array<Record<string, unknown>>;
  let pliId: string;

  type U = { id: string; carton_id: string; location_id: string };
  const freshUnit = async (): Promise<U> =>
    newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotA, locationId: unit.location_id });
  const row = (u: U, prev: string, next: string, by = STAFF_ID) =>
    `INSERT INTO carton_status_history (inventory_unit_id, carton_id, previous_status, new_status, location_id, changed_by_user_id, reason)
       VALUES ('${u.id}', '${u.carton_id}', '${prev}', '${next}', '${u.location_id}', '${by}', 'test');`;
  // Unit changes are made by the admin connection inside the same transaction
  // (the rule is about the unit's status, not who changed it).
  const setStatus = (u: U, status: string) =>
    `RESET ROLE; UPDATE inventory_units SET status = '${status}', pick_list_item_id = ${
      ["reserved", "selected", "dispatched"].includes(status) ? `'${pliId}'` : "NULL"
    } WHERE id = '${u.id}'; SET LOCAL ROLE authenticated;`;
  /** Runs the statements as STAFF (or the superuser connection) and really COMMITs. */
  const commit = async (statements: string, sub: string | null = STAFF_ID) => {
    try {
      await sql.begin(async (tx) => {
        if (sub) {
          await tx.unsafe("SET LOCAL ROLE authenticated");
          await tx.unsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub })}', true)`);
        }
        await tx.unsafe(statements);
      });
      return { ok: true as const, error: undefined, code: undefined };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message, code: (e as { code?: string }).code };
    }
  };
  const historyOf = (u: U) =>
    sql`SELECT previous_status, new_status FROM carton_status_history WHERE inventory_unit_id = ${u.id} ORDER BY id`;

  const hist = (over: Partial<Record<"unit" | "carton" | "loc" | "by" | "created" | "status", string | null>> = {}) => {
    const v = { unit: unit.id, carton: unit.carton_id, loc: unit.location_id, by: STAFF_ID, created: null, status: "available", ...over };
    const lit = (x: string | null) => (x === null ? "NULL" : `'${x}'`);
    return `INSERT INTO carton_status_history (inventory_unit_id, carton_id, previous_status, new_status, location_id, changed_by_user_id, reason${v.created ? ", created_at" : ""})
      VALUES (${lit(v.unit)}, ${lit(v.carton)}, 'available', ${lit(v.status)}, ${lit(v.loc)}, ${lit(v.by)}, 'test'${v.created ? `, '${v.created}'` : ""})
      RETURNING created_at = now() AS forced`;
  };

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_carton_status_history_integrity\.sql$/, "carton status history integrity");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0089', 'Other 0089') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    await seedCapabilityUser(sql, RC_ONLY, "fu_rc_only_89", [["receiving", "confirm"]]);
    fx = await seedPalletFixtures(sql, other.id as string);
    unit = await newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotA, locationId: await newStorageLocation(sql, "L89") });
    otherLoc = await newStorageLocation(sql, "L89");
    // A history row written before the migration (attributed to someone else on purpose).
    await sql`INSERT INTO carton_status_history (inventory_unit_id, carton_id, new_status, location_id, changed_by_user_id, created_at)
      VALUES (${unit.id}, 'LEGACY-MISMATCH', 'available', ${otherLoc}, ${NOBODY_ID}, '2020-01-01')`;
    legacyHistory = await sql`SELECT * FROM carton_status_history ORDER BY id`;
    // A pick-list line so units can be reserved/selected (0075 status/line rule). Seeded with triggers off (test only).
    pliId = await sql.begin(async (tx) => {
      await tx.unsafe(`SET LOCAL session_replication_role = replica`);
      const [pl] = await tx`INSERT INTO pick_lists (pick_list_number, customer_party_id, end_customer_party_id, flow_type, status)
        SELECT 'PL-0089-B', vendor_party_id, vendor_party_id, 'vmi', 'allocated' FROM wrr_documents WHERE wrr_number = 'WRR-PF-1' RETURNING id`;
      const [pli] = await tx`INSERT INTO pick_list_items (pick_list_id, item_id, item_code, lot_id, lot_number, location_id, location_label, qty, spq, number_of_boxes)
        VALUES (${pl.id}, ${fx.itemId}, 'ITEM-PF1', ${fx.lotA}, 'LOT-A', ${unit.location_id}, 'L89', 1, 1, 1) RETURNING id`;
      return pli.id as string;
    });

    await applyTarget(chain);
    await sql.unsafe(`GRANT USAGE ON SCHEMA public TO service_role`);
    await sql.unsafe(`GRANT SELECT, INSERT ON public.carton_status_history TO service_role`);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("R3: existing history rows are not changed by the migration", async () => {
    expect(await sql`SELECT * FROM carton_status_history ORDER BY id`).toEqual(legacyHistory);
  });

  it("R3 allowed: a capable user records history as themselves; a client created_at is replaced by now()", async () => {
    const ok = await attempt(sql, "authenticated", hist(), STAFF_ID);
    expect(ok).toMatchObject({ ok: true, rows: 1 });
    const forced = await asUser(sql, STAFF_ID, (tx) => tx.unsafe(hist({ created: "2000-01-01T00:00:00Z" })));
    expect(forced[0].forced).toBe(true);
  });

  it("R3 allowed: location_id may be NULL", async () => {
    expect(await attempt(sql, "authenticated", hist({ loc: null }), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
  });

  it("R14 allowed (real COMMIT, deferred): W1 order - unit available->reserved, then one row available->reserved", async () => {
    const u = await freshUnit();
    expect(await commit(`${setStatus(u, "reserved")} ${row(u, "available", "reserved")}`)).toMatchObject({ ok: true });
    expect(await historyOf(u)).toEqual([{ previous_status: "available", new_status: "reserved" }]);
  });

  it("R14 allowed (real COMMIT, deferred): W2 order - row reserved->available first, then the unit update", async () => {
    const u = await freshUnit();
    expect(await commit(setStatus(u, "reserved"), null)).toMatchObject({ ok: true }); // setup, no history
    expect(await commit(`${row(u, "reserved", "available")} ${setStatus(u, "available")}`)).toMatchObject({ ok: true });
    expect(await historyOf(u)).toEqual([{ previous_status: "reserved", new_status: "available" }]);
  });

  it("R14 allowed: two changes in one transaction are recorded against the first status (available->reserved->selected, row available->selected)", async () => {
    const u = await freshUnit();
    expect(
      await commit(`${setStatus(u, "reserved")} ${setStatus(u, "selected")} ${row(u, "available", "selected")}`),
    ).toMatchObject({ ok: true });
  });

  it("R14 rejected (a): rows available->dispatched and dispatched->available with no unit update", async () => {
    const u = await freshUnit();
    const r = await commit(`${row(u, "available", "dispatched")} ${row(u, "dispatched", "available")}`);
    expect(r).toMatchObject({ ok: false, code: "23514" });
    expect(r.error).toMatch(/violates the carton history rule/);
    expect(await historyOf(u)).toEqual([]);
  });

  it("R14 rejected (b): one row dispatched->available while the unit was already available and never updated", async () => {
    const u = await freshUnit();
    const r = await commit(row(u, "dispatched", "available"));
    expect(r).toMatchObject({ ok: false, code: "23514" });
    expect(await historyOf(u)).toEqual([]);
  });

  it("R14 rejected (c): unit set to reserved with rows available->reserved and reserved->selected", async () => {
    const u = await freshUnit();
    const r = await commit(`${setStatus(u, "reserved")} ${row(u, "available", "reserved")} ${row(u, "reserved", "selected")}`);
    expect(r).toMatchObject({ ok: false, code: "23514" });
    const [st] = await sql`SELECT status FROM inventory_units WHERE id = ${u.id}`;
    expect(st.status).toBe("available");
    expect(await historyOf(u)).toEqual([]);
  });

  it("R14 rejected: previous_status that is not the unit's status before the transaction", async () => {
    const u = await freshUnit();
    const r = await commit(`${setStatus(u, "quarantined")} ${row(u, "reserved", "quarantined")}`);
    expect(r).toMatchObject({ ok: false, code: "23514" });
  });

  it("R14 rejected: a unit changed and changed back in the transaction (no net change)", async () => {
    const u = await freshUnit();
    const r = await commit(`${setStatus(u, "quarantined")} ${setStatus(u, "available")} ${row(u, "quarantined", "available")}`);
    expect(r).toMatchObject({ ok: false, code: "23514" });
  });

  it("R14 rejected: a unit change rolled back to a savepoint does not count (baseline is not taken from xmin)", async () => {
    const u = await freshUnit();
    const r = await commit(
      `SAVEPOINT s1; ${setStatus(u, "quarantined")} ROLLBACK TO SAVEPOINT s1; ${row(u, "available", "quarantined")}`,
    );
    expect(r).toMatchObject({ ok: false, code: "23514" });
  });

  it("R14 allowed: a unit change made inside a released savepoint counts", async () => {
    const u = await freshUnit();
    const r = await commit(`SAVEPOINT s1; ${setStatus(u, "quarantined")} RELEASE SAVEPOINT s1; ${row(u, "available", "quarantined")}`);
    expect(r).toMatchObject({ ok: true });
  });

  it("R14: the baseline table is not reachable by API roles", async () => {
    for (const role of ["authenticated", "anon", "service_role"]) {
      const r = await attempt(sql, role, "SELECT 1 FROM public.carton_status_tx_baselines", STAFF_ID);
      expect(r.ok, role).toBe(false);
      expect(r.error, role).toMatch(/permission denied/);
    }
  });

  it("R14 rejected: a history row claiming a transition the unit did not make (new_status 'dispatched', unit still 'available'), for the API user and for the superuser connection", async () => {
    for (const [role, sub] of [["authenticated", STAFF_ID], [null, undefined]] as const) {
      const r = await attempt(sql, role, `${hist({ status: "dispatched" })}; ${IMMEDIATE}`, sub);
      expect(r.ok, String(role)).toBe(false);
      expect(r.error).toMatch(/violates the carton history rule/);
    }
  });

  it("R14 rejected: a caller whose insert policy passes (receiving.confirm) but who cannot read the unit; same message as a mismatch", async () => {
    const hidden = await attempt(sql, "authenticated", hist({ by: RC_ONLY }), RC_ONLY);
    const mismatch = await attempt(sql, "authenticated", hist({ carton: "DSGC-CTN-SOMETHING-ELSE" }), STAFF_ID);
    expect(hidden.ok).toBe(false);
    expect(hidden.error).toBe(mismatch.error);
    // the unit really is hidden from this caller
    expect(await attempt(sql, "authenticated", `SELECT 1 FROM inventory_units WHERE id = '${unit.id}'`, RC_ONLY)).toMatchObject({ ok: true, rows: 0 });
  });

  it("R3 rejected: a history row attributed to another user", async () => {
    const r = await attempt(sql, "authenticated", hist({ by: NOBODY_ID }), STAFF_ID);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/row-level security policy for table "carton_status_history"/);
  });

  it("R3 rejected: a user without receiving/pick/dispatch capability, even as themselves", async () => {
    const r = await attempt(sql, "authenticated", hist({ by: NOBODY_ID }), NOBODY_ID);
    expect(r.ok).toBe(false);
  });

  it("R14 rejected: carton_id or location_id that is not the unit's", async () => {
    const a = await attempt(sql, "authenticated", hist({ carton: "DSGC-CTN-SOMETHING-ELSE" }), STAFF_ID);
    const b = await attempt(sql, "authenticated", hist({ loc: otherLoc }), STAFF_ID);
    for (const r of [a, b]) {
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/violates the carton history rule/);
    }
  });

  it("R14: an unknown unit id gets the same message as a mismatch (no existence oracle)", async () => {
    const missing = await attempt(sql, "authenticated", hist({ unit: "00000000-0000-4000-8000-00000000dead" }), STAFF_ID);
    const mismatch = await attempt(sql, "authenticated", hist({ carton: "DSGC-CTN-SOMETHING-ELSE" }), STAFF_ID);
    expect(missing.ok).toBe(false);
    expect(missing.error).toBe(mismatch.error);
  });

  it("R14 rejected for BYPASSRLS and superuser connections too (guard is a trigger, not only a policy)", async () => {
    for (const role of ["service_role", null]) {
      const r = await attempt(sql, role, hist({ carton: "DSGC-CTN-SOMETHING-ELSE" }));
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/violates the carton history rule/);
    }
  });

  it("R3/R14 regression: 0076 release_expiry_blocked_pick_list still writes its history rows (definer writer)", async () => {
    // Expired, block_release lot with an allocated pick list, an active
    // commitment and one reserved carton. Seeded with triggers off (test only).
    const ids = await sql.begin(async (tx) => {
      await tx.unsafe(`SET LOCAL session_replication_role = replica`);
      const loc = unit.location_id;
      await tx`UPDATE items SET expiry_policy = 'block_release' WHERE id = ${fx.itemId}`;
      const [lot] = await tx`INSERT INTO lots (lot_number, wrr_item_id, item_id, flow_type, status, expiry_date)
        VALUES ('LOT-EXP', ${fx.wrrItemMain}, ${fx.itemId}, 'vmi', 'available', current_date - 30) RETURNING id`;
      const [bal] = await tx`INSERT INTO lot_location_balances (lot_id, location_id, qty_received, qty_remaining, qty_committed)
        VALUES (${lot.id}, ${loc}, 10, 10, 1) RETURNING id`;
      const [pl] = await tx`INSERT INTO pick_lists (pick_list_number, customer_party_id, end_customer_party_id, flow_type, status)
        SELECT 'PL-0089', vendor_party_id, vendor_party_id, 'vmi', 'allocated' FROM wrr_documents WHERE wrr_number = 'WRR-PF-1' RETURNING id`;
      const [pli] = await tx`INSERT INTO pick_list_items (pick_list_id, item_id, item_code, lot_id, lot_number, location_id, location_label, qty, spq, number_of_boxes)
        VALUES (${pl.id}, ${fx.itemId}, 'ITEM-PF1', ${lot.id}, 'LOT-EXP', ${loc}, 'L89', 1, 1, 1) RETURNING id`;
      const [c] = await tx`INSERT INTO inventory_commitments (commitment_number, pick_list_id, status, created_by_user_id)
        VALUES ('CM-0089', ${pl.id}, 'active', ${STAFF_ID}) RETURNING id`;
      await tx`INSERT INTO inventory_commitment_lines (commitment_id, pick_list_item_id, lot_location_balance_id, qty_committed, status)
        VALUES (${c.id}, ${pli.id}, ${bal.id}, 1, 'active')`;
      const [u] = await tx`INSERT INTO inventory_units (unit_id, unit_index, wrr_item_id, lot_id, location_id, carton_id, status, pick_list_item_id)
        VALUES (gen_random_uuid(), 9001, ${fx.wrrItemMain}, ${lot.id}, ${loc}, 'DSGC-CTN-EXP-1', 'reserved', ${pli.id}) RETURNING id`;
      return { pickListId: pl.id as string, unitId: u.id as string };
    });

    // W2 inserts history before updating the unit. Real COMMIT: the deferred check runs at commit.
    const res = await sql.begin(async (tx) => {
      await tx.unsafe("SET LOCAL ROLE authenticated");
      await tx.unsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: STAFF_ID })}', true)`);
      const [r] = await tx`SELECT public.release_expiry_blocked_pick_list(${ids.pickListId}, 'expired stock returned', true) AS res`;
      return r.res as Record<string, unknown>;
    });
    expect(res).toMatchObject({ ok: true });
    const rows = await sql`SELECT carton_id, location_id, changed_by_user_id, previous_status, new_status
      FROM carton_status_history WHERE inventory_unit_id = ${ids.unitId}`;
    expect(rows).toEqual([
      { carton_id: "DSGC-CTN-EXP-1", location_id: unit.location_id, changed_by_user_id: STAFF_ID, previous_status: "reserved", new_status: "available" },
    ]);
    const [st] = await sql`SELECT status FROM inventory_units WHERE id = ${ids.unitId}`;
    expect(st.status).toBe("available");
  });
});
