// Real-Postgres checks for 0090_inspection_case_held_quantity.sql.
//
// Requirement covered: R-IN-2, specs/23-carton-level-traceability/
//   amendment-inspection-sampling-and-holds.md ("An inspection case SHALL
//   record ... the quantity held"), §4 Q4 (base units and cartons, fixed when
//   the case opens).
// Decision covered ("HELD"): specs/00-steering/revision-log.md 2026-12-11
//   "Phase 1 merge" - add the columns now, require them later; positive,
//   both-or-neither, within the lot group, fixed once set.
// Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { STAFF_ID, attempt, hasLiveDb, seedAuthUsers, seedPalletFixtures, type PalletFixtures } from "./helpers/real-postgres";
import { applyTarget, openChain, type Chain } from "./helpers/phase1-followups";

describe.skipIf(!hasLiveDb)("0090_inspection_case_held_quantity (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let vendorId: string;
  let groupA: string; // LOT-A, 5 cartons, 50 units - holds the committed case
  let groupB: string; // LOT-B, 5 cartons, 50 units - free for insert attempts
  let heldCase: string; // grouped case with held 40 / 4
  let legacyCase: string; // transfer case from before the migration

  const caseInsert = (o: { lot: string; group: string | null; qty: number | null; ctn: number | null; by?: string }) =>
    `INSERT INTO inspection_cases (context_type, source_ref_type, source_ref_id, lot_id, item_id, party_id, flow_type, opened_by, lot_group_id, held_quantity, held_carton_count)
     VALUES ('inbound', 'wrr_item', '${fx.wrrItemMain}', '${o.lot}', '${fx.itemId}', '${vendorId}', 'vmi', '${o.by ?? STAFF_ID}',
             ${o.group ? `'${o.group}'` : "NULL"}, ${o.qty ?? "NULL"}, ${o.ctn ?? "NULL"})`;

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_inspection_case_held_quantity\.sql$/, "inspection case held quantity");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0090', 'Other 0090') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    fx = await seedPalletFixtures(sql, other.id as string);
    [{ vendor_party_id: vendorId }] = (await sql`SELECT vendor_party_id FROM wrr_documents WHERE wrr_number = 'WRR-PF-1'`) as unknown as Array<{ vendor_party_id: string }>;
    const mkGroup = async (lot: string) => {
      const [g] = await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination, scan_mode)
        VALUES (${fx.wrrItemMain}, ${lot}, 5, 50, 'inspection', 'pallet') RETURNING id`;
      return g.id as string;
    };
    groupA = await mkGroup("LOT-A");
    groupB = await mkGroup("LOT-B");
    const [lc] = await sql`INSERT INTO inspection_cases (context_type, source_ref_type, source_ref_id, lot_id, item_id, party_id, flow_type, opened_by)
      VALUES ('transfer', 'transfer_line', gen_random_uuid(), ${fx.lotA}, ${fx.itemId}, ${vendorId}, 'vmi', ${STAFF_ID}) RETURNING id`;
    legacyCase = lc.id as string;

    await applyTarget(chain);

    const [hc] = await sql.unsafe(caseInsert({ lot: fx.lotA, group: groupA, qty: 40, ctn: 4 }) + " RETURNING id");
    heldCase = hc.id as string;
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("R-IN-2 / HELD: held_quantity and held_carton_count are nullable integers; a legacy case keeps NULL", async () => {
    const cols = await sql`SELECT column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'inspection_cases' AND column_name IN ('held_quantity', 'held_carton_count') ORDER BY 1`;
    expect(cols).toEqual([
      { column_name: "held_carton_count", data_type: "integer", is_nullable: "YES" },
      { column_name: "held_quantity", data_type: "integer", is_nullable: "YES" },
    ]);
    const [l] = await sql`SELECT held_quantity, held_carton_count FROM inspection_cases WHERE id = ${legacyCase}`;
    expect(l).toEqual({ held_quantity: null, held_carton_count: null });
  });

  it("HELD allowed: an inspector opens a grouped case holding the whole lot group (50 units, 5 cartons)", async () => {
    expect(await attempt(sql, "authenticated", caseInsert({ lot: fx.lotB, group: groupB, qty: 50, ctn: 5 }), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
  });

  it("HELD allowed (add now, require later): a new case without held values", async () => {
    expect(await attempt(sql, "authenticated", caseInsert({ lot: fx.lotB, group: groupB, qty: null, ctn: null }), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
  });

  it.each([
    ["zero quantity", 0, 1, /inspection_cases_held_quantity_positive/],
    ["negative cartons", 10, -1, /inspection_cases_held_carton_count_positive/],
    ["quantity without cartons", 10, null, /inspection_cases_held_both_or_neither/],
    ["cartons without quantity", null, 1, /inspection_cases_held_both_or_neither/],
    ["quantity above the lot group", 51, 5, /exceeds the lot group/],
    ["cartons above the lot group", 50, 6, /exceeds the lot group/],
  ])("HELD rejected for an inspector: %s", async (_n, qty, ctn, err) => {
    const r = await attempt(sql, "authenticated", caseInsert({ lot: fx.lotB, group: groupB, qty: qty as number | null, ctn: ctn as number | null }), STAFF_ID);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(err);
  });

  it("HELD rejected for BYPASSRLS / superuser too: quantity above the lot group", async () => {
    const r = await attempt(sql, null, caseInsert({ lot: fx.lotB, group: groupB, qty: 999, ctn: 5 }));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/exceeds the lot group/);
  });

  it("HELD: a case without a lot group has no group bound", async () => {
    const r = await attempt(sql, null, `INSERT INTO inspection_cases (context_type, source_ref_type, source_ref_id, lot_id, item_id, party_id, flow_type, opened_by, held_quantity, held_carton_count)
      VALUES ('transfer', 'transfer_line', gen_random_uuid(), '${fx.lotA}', '${fx.itemId}', '${vendorId}', 'vmi', '${STAFF_ID}', 999, 99)`);
    expect(r).toMatchObject({ ok: true, rows: 1 });
  });

  it.each([
    ["changed", "held_quantity = 30, held_carton_count = 3"],
    ["cleared", "held_quantity = NULL, held_carton_count = NULL"],
    ["quantity only changed", "held_quantity = 41"],
  ])("HELD: once set, held values cannot be %s (even by the superuser connection)", async (_n, set) => {
    const r = await attempt(sql, null, `UPDATE inspection_cases SET ${set} WHERE id = '${heldCase}'`);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/fixed once set|both_or_neither/);
  });

  it("HELD: a case with NULL held values can be set once (legacy case backfill)", async () => {
    expect(await attempt(sql, null, `UPDATE inspection_cases SET held_quantity = 10, held_carton_count = 1 WHERE id = '${legacyCase}'`)).toMatchObject({ ok: true, rows: 1 });
  });

  it("HELD: linking a lot group later re-checks the bound", async () => {
    // Insert without a group (no bound), then link the group: rolled back either way.
    const two = await sql
      .begin(async (tx) => {
        const [c] = await tx.unsafe(caseInsert({ lot: fx.lotB, group: null, qty: 60, ctn: 5 }) + " RETURNING id");
        await tx.unsafe(`UPDATE inspection_cases SET lot_group_id = '${groupB}' WHERE id = '${c.id}'`);
        throw new Error("__no_error__");
      })
      .catch((e: Error) => e.message);
    expect(two).toMatch(/exceeds the lot group/);
  });
});
