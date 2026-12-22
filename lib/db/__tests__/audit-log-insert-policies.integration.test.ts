// Real-Postgres checks for 0093_audit_log_insert_policies_narrowed.sql.
//
// Requirements covered:
//   "13 R2.3"  specs/13-trading-orders-and-pricing/requirements.md R2.3 - a price
//              override and its reason are appended to an immutable audit log
//              (freezeTradingPrice Step 8 row still accepted; no other row may
//              ride on that policy - 0086 verification forged scan_mode_changed).
//   "08 SHORT" specs/08-outgoing-withdrawal-and-two-stage-commitment shortage
//              reporting (tasks.md "Shortage (v1)"; requirements.md D-PK2) - the
//              reportLocationShortage audit row is accepted for pick_list.execute
//              holders and nothing else.
// Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import {
  NOBODY_ID,
  STAFF_ID,
  attempt,
  hasLiveDb,
  seedAuthUsers,
  seedCapabilityUser,
  seedPalletFixtures,
  type PalletFixtures,
} from "./helpers/real-postgres";
import { applyTarget, newStorageLocation, openChain, type Chain } from "./helpers/phase1-followups";

const SUP = "dddddddd-0093-4000-8000-000000000001"; // supervisor
const ADM = "dddddddd-0093-4000-8000-000000000002"; // administrator
const READER = "dddddddd-0093-4000-8000-000000000003"; // pick_list.read only (can read the line, no execute)

describe.skipIf(!hasLiveDb)("0093_audit_log_insert_policies_narrowed (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let supLine: string; // trading_invoice_lines row created by SUP
  let admLine: string; // created by ADM
  let pickLine: string; // pick_list_items row

  const audit = (o: { actor: string; action?: string; entityType?: string; entity: string }) =>
    `INSERT INTO audit_log (actor_user_id, actor_role, action, entity_type, entity_id, before_data, after_data, correlation_id)
     VALUES ('${o.actor}', 'role', '${o.action ?? "trading_price_override"}', '${o.entityType ?? "trading_invoice_lines"}',
             '${o.entity}', '{"before": 1}', '{"after": 2}', gen_random_uuid()::text)`;
  const shortage = (o: { actor: string; action?: string; entityType?: string; entity?: string }) =>
    audit({ action: "pick_list_shortage_reported", entityType: "pick_list_item", entity: pickLine, ...o });

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_audit_log_insert_policies_narrowed\.sql$/, "audit_log insert policies narrowed");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0093', 'Other 0093') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    for (const [id, role] of [[SUP, "supervisor"], [ADM, "administrator"]]) {
      await sql`INSERT INTO auth.users (id) VALUES (${id})`;
      await sql`INSERT INTO user_profiles (id, display_name, status) VALUES (${id}, ${role}, 'active')`;
      await sql`INSERT INTO user_roles (user_id, role_id) SELECT ${id}, id FROM roles WHERE key = ${role}`;
    }
    await seedCapabilityUser(sql, READER, "fu_pick_reader", [["pick_list", "read"]]);
    fx = await seedPalletFixtures(sql, other.id as string);
    // Frozen sale lines (Step 7 output), seeded directly; FK targets are not under test.
    const mkLine = async (by: string) =>
      sql.begin(async (tx) => {
        await tx.unsafe(`SET LOCAL session_replication_role = replica`);
        const [l] = await tx`INSERT INTO trading_invoice_lines (direction, pick_list_item_id, party_id, item_id, qty, buy_cost, sell_price,
            margin_amount, currency, source_policy_id, snapshot_hash, locked_at, created_by_user_id)
          VALUES ('sale', gen_random_uuid(), ${other.id as string}, ${fx.itemId}, 1, 5, 9, 4, 'PHP', gen_random_uuid(), md5(random()::text), now(), ${by})
          RETURNING id`;
        return l.id as string;
      });
    supLine = await mkLine(SUP);
    admLine = await mkLine(ADM);
    const loc = await newStorageLocation(sql, "L93");
    const [pl] = await sql`INSERT INTO pick_lists (pick_list_number, customer_party_id, end_customer_party_id, flow_type)
      VALUES ('PL-0093', ${other.id as string}, ${other.id as string}, 'vmi') RETURNING id`;
    [{ id: pickLine }] = (await sql`INSERT INTO pick_list_items (pick_list_id, item_id, item_code, lot_id, lot_number, location_id, location_label, qty, spq, number_of_boxes)
      VALUES (${pl.id as string}, ${fx.itemId}, 'ITEM-PF1', ${fx.lotA}, 'LOT-A', ${loc}, 'L93', 10, 10, 1) RETURNING id`) as unknown as Array<{ id: string }>;

    await applyTarget(chain);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  describe("trading price override (13 R2.3)", () => {
    it("13 R2.3 allowed: an override holder appends the override audit row for the sale line they froze", async () => {
      expect(await attempt(sql, "authenticated", audit({ actor: SUP, entity: supLine }), SUP)).toMatchObject({ ok: true, rows: 1 });
      expect(await attempt(sql, "authenticated", audit({ actor: ADM, entity: admLine }), ADM)).toMatchObject({ ok: true, rows: 1 });
    });

    it("13 R2.3 rejected: a forged scan_mode_changed row by an override holder (the 0086 verification probe)", async () => {
      for (const who of [SUP, ADM]) {
        const r = await attempt(sql, "authenticated", audit({ actor: who, action: "scan_mode_changed", entityType: "items", entity: fx.itemId }), who);
        expect(r.ok).toBe(false);
        expect(r.error).toMatch(/row-level security policy for table "audit_log"/);
      }
    });

    it("13 R2.3 rejected: an override row attributed to another user", async () => {
      expect((await attempt(sql, "authenticated", audit({ actor: ADM, entity: supLine }), SUP)).ok).toBe(false);
    });

    it("13 R2.3 rejected: an override row for a line the caller did not create, or for no line at all", async () => {
      expect((await attempt(sql, "authenticated", audit({ actor: SUP, entity: admLine }), SUP)).ok).toBe(false);
      expect((await attempt(sql, "authenticated", audit({ actor: SUP, entity: "00000000-0000-4000-8000-00000000beef" }), SUP)).ok).toBe(false);
    });

    it("13 R2.3 rejected: the override action under another entity type", async () => {
      expect((await attempt(sql, "authenticated", audit({ actor: SUP, entityType: "pick_list_item", entity: supLine }), SUP)).ok).toBe(false);
    });

    it("13 R2.3 rejected: a caller without trading_prices.override, even with the Step 8 shape", async () => {
      expect((await attempt(sql, "authenticated", audit({ actor: STAFF_ID, entity: supLine }), STAFF_ID)).ok).toBe(false);
    });
  });

  describe("location shortage report (08 SHORT)", () => {
    it("08 SHORT allowed: a warehouse_staff picker with pick_list.execute inserts the shortage row", async () => {
      expect(await attempt(sql, "authenticated", shortage({ actor: STAFF_ID }), STAFF_ID)).toMatchObject({ ok: true, rows: 1 });
    });

    it("08 SHORT allowed: supervisor and administrator insert the shortage row", async () => {
      for (const who of [SUP, ADM]) {
        expect(await attempt(sql, "authenticated", shortage({ actor: who }), who)).toMatchObject({ ok: true, rows: 1 });
      }
    });

    it("08 SHORT rejected: a forged actor", async () => {
      expect((await attempt(sql, "authenticated", shortage({ actor: SUP }), STAFF_ID)).ok).toBe(false);
    });

    it("08 SHORT rejected: another action or another entity_type on the shortage policy", async () => {
      expect((await attempt(sql, "authenticated", shortage({ actor: STAFF_ID, action: "pick_list_cancelled" }), STAFF_ID)).ok).toBe(false);
      expect((await attempt(sql, "authenticated", shortage({ actor: STAFF_ID, entityType: "pick_list" }), STAFF_ID)).ok).toBe(false);
    });

    it("08 SHORT rejected: a non-existent pick_list_items line", async () => {
      expect((await attempt(sql, "authenticated", shortage({ actor: STAFF_ID, entity: "00000000-0000-4000-8000-00000000beef" }), STAFF_ID)).ok).toBe(false);
    });

    it("08 SHORT rejected: a role without pick_list.execute (one that can read the line, and one with no role)", async () => {
      for (const who of [READER, NOBODY_ID]) {
        const r = await attempt(sql, "authenticated", shortage({ actor: who }), who);
        expect(r.ok).toBe(false);
        expect(r.error).toMatch(/row-level security policy for table "audit_log"/);
      }
      // The reader really can see the line, so the rejection is the capability, not visibility.
      expect(await attempt(sql, "authenticated", `SELECT 1 FROM pick_list_items WHERE id = '${pickLine}'`, READER)).toMatchObject({ ok: true, rows: 1 });
    });

    it("08 SHORT / 13 R2.3 rejected: the forged scan_mode_changed row by a pick_list.execute holder", async () => {
      for (const who of [STAFF_ID, SUP]) {
        const r = await attempt(sql, "authenticated", audit({ actor: who, action: "scan_mode_changed", entityType: "items", entity: fx.itemId }), who);
        expect(r.ok).toBe(false);
      }
    });
  });
});
