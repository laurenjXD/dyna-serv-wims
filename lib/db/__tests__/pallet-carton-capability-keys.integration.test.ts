// Real-Postgres checks for 0087_pallet_and_carton_capability_keys.sql.
//
// Decision covered (named "CAP" in each check):
//   specs/00-steering/revision-log.md 2026-12-10 "Decisions: inspection quantity
//   held, pallet capability keys, combine and split records" (capability keys
//   bullet) + 2026-12-11 "Phase 1 merge" (second sign-off; canonical statuses
//   govern). Source: specs/23-carton-level-traceability/
//   amendment-label-printing-placement.md §6 Q4.
//
// Roles are seeded BEFORE the migration so the seed rule is checked against
// custom roles as well as system roles. Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import {
  STAFF_ID,
  attempt,
  hasLiveDb,
  insertPallet,
  seedAuthUsers,
  seedCapabilityUser,
  seedPalletFixtures,
  type PalletFixtures,
} from "./helpers/real-postgres";
import { applyTarget, newStorageLocation, newUnit, openChain, type Chain } from "./helpers/phase1-followups";

const U = (n: number) => `dddddddd-0087-4000-8000-${String(n).padStart(12, "0")}`;
const RC = U(1); // custom role, receiving.confirm only (before 0087)
const IP = U(2); // custom role, inspection.perform only (before 0087)
const PE = U(3); // custom role, pick_list.execute only (before 0087)
const RC_NEW = U(4); // custom role created after 0087: receiving.confirm only, no pallets.split
const SPLIT = U(5); // custom role created after 0087: pallets.split only
const DE = U(6); // custom role, dispatch.execute only (before 0087)
const PE_NEW = U(7); // custom role created after 0087: pick_list.execute only, no cartons.breakout

describe.skipIf(!hasLiveDb)("0087_pallet_and_carton_capability_keys (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let unit: { id: string; carton_id: string; location_id: string };

  const keysOf = async (roleKey: string) =>
    (
      await sql`SELECT p.resource || '.' || p.action AS k FROM role_permissions rp
        JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.id = rp.permission_id
        WHERE r.key = ${roleKey} AND p.resource IN ('pallets', 'cartons') ORDER BY 1`
    ).map((r) => r.k as string);

  const breakout = (reason: string) =>
    `INSERT INTO carton_breakout_events (inventory_unit_id, carton_id, from_location_id, reason)
     VALUES ('${unit.id}', '${unit.carton_id}', '${unit.location_id}', '${reason}')`;

  const childInsert = (parentId: string, pid: string) =>
    `INSERT INTO pallets (pallet_id, item_id, lot_number, lot_id, carton_count, parent_pallet_id)
     VALUES ('${pid}', '${fx.itemId}', 'LOT-A', '${fx.lotA}', 2, '${parentId}')`;
  const rootInsert = (pid: string) =>
    `INSERT INTO pallets (pallet_id, item_id, lot_number, lot_id, carton_count)
     VALUES ('${pid}', '${fx.itemId}', 'LOT-A', '${fx.lotA}', 2)`;

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_pallet_and_carton_capability_keys\.sql$/, "pallet and carton capability keys");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0087', 'Other 0087') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    await seedCapabilityUser(sql, RC, "fu_rc", [["receiving", "confirm"]]);
    await seedCapabilityUser(sql, IP, "fu_ip", [["inspection", "perform"]]);
    await seedCapabilityUser(sql, PE, "fu_pe", [["pick_list", "execute"]]);
    await seedCapabilityUser(sql, DE, "fu_de", [["dispatch", "execute"]]);
    fx = await seedPalletFixtures(sql, other.id as string);
    unit = await newUnit(sql, { wrrItemId: fx.wrrItemMain, lotId: fx.lotA, locationId: await newStorageLocation(sql, "L87") });

    await applyTarget(chain);

    await seedCapabilityUser(sql, RC_NEW, "fu_rc_new", [["receiving", "confirm"]]);
    await seedCapabilityUser(sql, SPLIT, "fu_split", [["pallets", "split"]]);
    await seedCapabilityUser(sql, PE_NEW, "fu_pe_new", [["pick_list", "execute"]]);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("CAP: the catalog holds pallets.split, pallets.combine and cartons.breakout", async () => {
    const rows = await sql`SELECT resource || '.' || action AS k FROM permissions
      WHERE (resource, action) IN (('pallets','split'), ('pallets','combine'), ('cartons','breakout')) AND is_active ORDER BY 1`;
    expect(rows.map((r) => r.k)).toEqual(["cartons.breakout", "pallets.combine", "pallets.split"]);
  });

  it("CAP: every role holding receiving.confirm (system and custom) holds all three keys at the same scope kind", async () => {
    const missing = await sql`
      SELECT r.key, k.resource, k.action FROM role_permissions rp
      JOIN roles r ON r.id = rp.role_id
      JOIN permissions src ON src.id = rp.permission_id AND src.resource = 'receiving' AND src.action = 'confirm'
      CROSS JOIN (VALUES ('pallets','split'), ('pallets','combine'), ('cartons','breakout')) AS k(resource, action)
      WHERE r.key NOT IN ('fu_rc_new')
        AND NOT EXISTS (SELECT 1 FROM role_permissions rp2 JOIN permissions p2 ON p2.id = rp2.permission_id
          WHERE rp2.role_id = rp.role_id AND rp2.scope_kind = rp.scope_kind AND p2.resource = k.resource AND p2.action = k.action)`;
    expect(missing).toEqual([]);
    for (const key of ["warehouse_staff", "supervisor", "fu_rc"]) {
      expect(await keysOf(key)).toEqual(["cartons.breakout", "pallets.combine", "pallets.split"]);
    }
  });

  it("CAP (current access unchanged): roles holding inspection.perform, pick_list.execute or dispatch.execute (without receiving.confirm) get cartons.breakout only", async () => {
    for (const key of ["fu_ip", "fu_pe", "fu_de"]) expect(await keysOf(key)).toEqual(["cartons.breakout"]);
  });

  it("CAP (current access unchanged): every role that could insert a breakout reason before 0087 holds cartons.breakout at the same scope; the 'lose carton breakout' NOTICE prints nothing", async () => {
    const missing = await sql`
      SELECT DISTINCT r.key FROM role_permissions rp
      JOIN roles r ON r.id = rp.role_id
      JOIN permissions src ON src.id = rp.permission_id
      WHERE (src.resource, src.action) IN (('receiving','confirm'), ('inspection','perform'), ('pick_list','execute'), ('dispatch','execute'))
        AND r.key NOT IN ('fu_rc_new', 'fu_pe_new')
        AND NOT EXISTS (SELECT 1 FROM role_permissions rp2 JOIN permissions p2 ON p2.id = rp2.permission_id
          WHERE rp2.role_id = rp.role_id AND rp2.scope_kind = rp.scope_kind AND p2.resource = 'cartons' AND p2.action = 'breakout')`;
    expect(missing).toEqual([]);
    expect(chain.notices.filter((n) => /lose carton breakout/.test(n))).toEqual([]);
  });

  describe("CAP: a child pallet (split) needs pallets.split instead of receiving.confirm", () => {
    let parentId: string;
    beforeAll(async () => {
      const [p] = await insertPallet(fx, { pallet_id: "PLT-0087-PARENT" }, sql);
      parentId = p.id as string;
    });

    it("allowed: warehouse_staff (seeded the key) inserts a child pallet - current access unchanged", async () => {
      const r = await attempt(sql, "authenticated", childInsert(parentId, "PLT-0087-C1"), STAFF_ID);
      expect(r).toMatchObject({ ok: true, rows: 1 });
    });

    it("allowed: a pallets.split-only role inserts a child pallet", async () => {
      const r = await attempt(sql, "authenticated", childInsert(parentId, "PLT-0087-C2"), SPLIT);
      expect(r).toMatchObject({ ok: true, rows: 1 });
    });

    it("rejected: receiving.confirm without pallets.split cannot insert a child pallet", async () => {
      const r = await attempt(sql, "authenticated", childInsert(parentId, "PLT-0087-C3"), RC_NEW);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/row-level security policy for table "pallets"/);
    });

    it("root pallet unchanged: receiving.confirm still inserts a root pallet; pallets.split alone cannot", async () => {
      expect(await attempt(sql, "authenticated", rootInsert("PLT-0087-R1"), RC_NEW)).toMatchObject({ ok: true, rows: 1 });
      const r = await attempt(sql, "authenticated", rootInsert("PLT-0087-R2"), SPLIT);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/row-level security policy for table "pallets"/);
    });
  });

  describe("CAP: carton breakout needs cartons.breakout in addition to the per-reason capability", () => {
    it("allowed: warehouse_staff breaks out a carton for a pick", async () => {
      expect(await attempt(sql, "authenticated", breakout("pick"), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
    });

    it("allowed: an inspection.perform role (seeded cartons.breakout) records an inspection_sample breakout", async () => {
      expect(await attempt(sql, "authenticated", breakout("inspection_sample"), IP)).toMatchObject({ ok: true, rows: 1 });
    });

    it("allowed (current access unchanged): a custom picker and a custom dispatcher created before 0087 keep their breakout reasons", async () => {
      for (const [uid, reasons] of [[PE, ["pick", "damaged", "supervisor_check"]], [DE, ["withdrawal", "damaged", "supervisor_check"]]] as const) {
        for (const reason of reasons) {
          expect(await attempt(sql, "authenticated", breakout(reason), uid), `${uid} ${reason}`).toMatchObject({ ok: true, rows: 1 });
        }
      }
    });

    it("rejected: pick_list.execute without cartons.breakout (role created after 0087) cannot record a pick breakout", async () => {
      const r = await attempt(sql, "authenticated", breakout("pick"), PE_NEW);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/row-level security policy for table "carton_breakout_events"/);
    });

    it("rejected: cartons.breakout does not replace the per-reason capability (receiving.confirm role, reason pick)", async () => {
      const r = await attempt(sql, "authenticated", breakout("pick"), RC);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/row-level security policy for table "carton_breakout_events"/);
    });
  });

  it("CAP: pallets.combine is seeded only - no policy or trigger function references it (no combine record exists in 0079-0081)", async () => {
    const pols = await sql`SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND (coalesce(qual, '') ~ 'combine' OR coalesce(with_check, '') ~ 'combine')`;
    expect(pols).toEqual([]);
    const fns = await sql`SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosrc ~ '''combine'''`;
    expect(fns).toEqual([]);
  });

  // Runs last: it changes role grants.
  it("CAP (re-run): re-applying 0087 grants nothing - a key an administrator removed stays removed, and roles created after 0087 get no keys", async () => {
    await sql`DELETE FROM role_permissions rp USING roles r, permissions p
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
        AND r.key = 'fu_pe' AND p.resource = 'cartons' AND p.action = 'breakout'`;
    expect(await keysOf("fu_pe")).toEqual([]);
    const snapshot = () => sql`SELECT role_id, permission_id, scope_kind FROM role_permissions ORDER BY 1, 2, 3`;
    const before = await snapshot();

    await applyTarget(chain);
    await applyTarget(chain);

    expect(await snapshot()).toEqual(before);
    expect(await keysOf("fu_pe")).toEqual([]);
    expect(await keysOf("fu_rc_new")).toEqual([]);
    expect(await keysOf("fu_pe_new")).toEqual([]);
    expect(chain.notices.filter((n) => /0087/.test(n))).toEqual([]);
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM permissions
      WHERE (resource, action) IN (('pallets', 'split'), ('pallets', 'combine'), ('cartons', 'breakout'))`;
    expect(n).toBe(3);
    // the removal is effective: the picker can no longer record a pick breakout
    expect((await attempt(sql, "authenticated", breakout("pick"), PE)).ok).toBe(false);
  });
});
