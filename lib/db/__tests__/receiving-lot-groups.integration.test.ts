// Real-Postgres verification for migration 0077_receiving_lot_groups.sql.
//
// Traceability:
//   specs/00-steering/receiving-lot-groups-and-location-customisation-amendment.md
//     §3.1, R-LG-5 (one lot segment per group), R-LG-6 (non-empty lot, no
//     duplicate group), R-LG-8 (lot identity stays lots.lot_id).
//   specs/07-incoming-receiving/tasks.md — Amendment 2026-12-10, Phase 1.
//
// Requires TEST_DATABASE_URL or DATABASE_URL pointing at a DISPOSABLE Postgres
// (this file drops the public/auth/rbac_internal schemas). Skipped otherwise.
//
// Strategy: apply every migration before 0077, seed legacy wrr_items, then
// apply 0077 so the backfill is exercised against real legacy rows.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postgres, { type Sql } from "postgres";

const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const hasLiveDb = connectionString.length > 0;

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../supabase/migrations");
const TARGET = "0077_receiving_lot_groups.sql";

const STAFF_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const NOBODY_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2";
const PARTY_USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3";

describe.skipIf(!hasLiveDb)("0077_receiving_lot_groups (real Postgres)", () => {
  let sql: Sql;
  let partyId: string;
  let otherPartyId: string;
  let itemId: string;
  let wrrId: string;
  const legacy: Record<string, string> = {};

  async function applyMigrations(files: string[]) {
    for (const file of files) {
      const contents = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      try {
        await sql.unsafe(contents);
      } catch (err) {
        throw new Error(`Migration ${file} failed to apply: ${(err as Error).message}`);
      }
    }
  }

  async function asUser<T>(userId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
    let result!: T;
    await sql
      .begin(async (tx) => {
        await tx.unsafe(`SET LOCAL ROLE authenticated`);
        await tx.unsafe(
          `SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: userId })}', true)`,
        );
        result = await fn(tx as unknown as Sql);
        throw new Error("__rollback__");
      })
      .catch((e: Error) => {
        if (e.message !== "__rollback__") throw e;
      });
    return result;
  }

  beforeAll(async () => {
    sql = postgres(connectionString, { prepare: false, max: 1 });
    await sql.unsafe(`DROP SCHEMA IF EXISTS public CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS auth CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS rbac_internal CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS offline_internal CASCADE`);
    await sql.unsafe(`CREATE SCHEMA public`);
    await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS auth`);
    await sql.unsafe(`
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
      $$`);
    await sql.unsafe(
      `CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$`,
    );
    await sql.unsafe(`CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY)`);
    await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS storage`);
    await sql.unsafe(`CREATE TABLE IF NOT EXISTS storage.buckets (
      id text PRIMARY KEY, name text NOT NULL, public boolean NOT NULL DEFAULT false,
      file_size_limit bigint, allowed_mime_types text[])`);
    await sql.unsafe(
      `CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text NOT NULL)`,
    );
    await sql.unsafe(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    END $$;`);

    const all = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const before = all.filter((f) => f < TARGET);
    await applyMigrations(before);

    // ---- seed LEGACY data (pre-0077 shape: lot_number on the line) ----
    const [p] = await sql`INSERT INTO parties (code, name) VALUES ('VEND-LG', 'Lot Group Vendor') RETURNING id`;
    partyId = p.id as string;
    const [p2] = await sql`INSERT INTO parties (code, name) VALUES ('VEND-LG2', 'Other Vendor') RETURNING id`;
    otherPartyId = p2.id as string;
    const [item] = await sql`
      INSERT INTO items (code, name, barcode, volume_cbm, spq)
      VALUES ('ITEM-LG', 'Lot Group Item', 'BC-LG', 0.5, 10) RETURNING id`;
    itemId = item.id as string;

    for (const id of [STAFF_ID, NOBODY_ID, PARTY_USER_ID]) {
      await sql`INSERT INTO auth.users (id) VALUES (${id})`;
      await sql`INSERT INTO user_profiles (id, display_name, status) VALUES (${id}, ${"U-" + id.slice(-1)}, 'active')`;
    }
    await sql`INSERT INTO user_roles (user_id, role_id) SELECT ${STAFF_ID}, id FROM roles WHERE key = 'warehouse_staff'`;
    await sql`INSERT INTO user_roles (user_id, role_id) SELECT ${PARTY_USER_ID}, id FROM roles WHERE key = 'party_user'`;
    await sql`INSERT INTO user_party_scopes (user_id, party_id) VALUES (${PARTY_USER_ID}, ${otherPartyId})`;

    const [wrr] = await sql`
      INSERT INTO wrr_documents (wrr_number, vendor_party_id, flow_type, status, staged_by_user_id)
      VALUES ('WRR-LG-1', ${partyId}, 'vmi', 'receiving_in_progress', ${STAFF_ID}) RETURNING id`;
    wrrId = wrr.id as string;

    const mk = async (
      key: string,
      lot: string,
      expected: number,
      scanned: number,
      disposition: "store" | "inspect",
    ) => {
      const [r] = await sql`
        INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, scanned_qty, unit_cbm, uom, disposition)
        VALUES (${wrrId}, ${itemId}, ${lot}, ${expected}, ${scanned}, 0.5, 'CTN', ${disposition})
        RETURNING id`;
      legacy[key] = r.id as string;
    };
    await mk("store", "LOT-STORE", 50, 50, "store"); // 5 cartons at SPQ 10
    await mk("inspect", "LOT-INSP", 25, 25, "inspect"); // 3 cartons (ceil 2.5)
    await mk("unscanned", "LOT-NONE", 10, 0, "store"); // no group expected

    await applyMigrations([TARGET]);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("creates the table and rejects a duplicate (wrr_item_id, lot_number, destination)", async () => {
    await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
      VALUES (${legacy.unscanned}, 'DUP-1', 1, 10, 'storage')`;
    await expect(
      sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
        VALUES (${legacy.unscanned}, 'DUP-1', 2, 20, 'storage')`,
    ).rejects.toThrow(/duplicate key|unique/i);
    // Same lot, different destination is a different physical group.
    await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
      VALUES (${legacy.unscanned}, 'DUP-1', 1, 5, 'missing')`;
  });

  it("rejects blank lot numbers, non-positive counts and unknown destinations", async () => {
    const bad = (lot: string, cartons: number, qty: number, dest: string) =>
      sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
        VALUES (${legacy.unscanned}, ${lot}, ${cartons}, ${qty}, ${dest})`;
    await expect(bad("   ", 1, 1, "storage")).rejects.toThrow(/check/i);
    await expect(bad("L", 0, 1, "storage")).rejects.toThrow(/check/i);
    await expect(bad("L", 1, 0, "storage")).rejects.toThrow(/check/i);
    await expect(bad("L", 1, 1, "elsewhere")).rejects.toThrow(/check/i);
    await expect(bad("x".repeat(101), 1, 1, "storage")).rejects.toThrow(/too long|value too long/i);
  });

  it("backfills exactly one group per legacy line that has scans, mapping disposition to destination", async () => {
    const store = await sql`SELECT * FROM receiving_lot_groups WHERE wrr_item_id = ${legacy.store}`;
    expect(store).toHaveLength(1);
    expect(store[0]).toMatchObject({ lot_number: "LOT-STORE", quantity: 50, carton_count: 5, destination: "storage" });

    const insp = await sql`SELECT * FROM receiving_lot_groups WHERE wrr_item_id = ${legacy.inspect}`;
    expect(insp).toHaveLength(1);
    expect(insp[0]).toMatchObject({ lot_number: "LOT-INSP", quantity: 25, carton_count: 3, destination: "inspection" });

    // scanned_qty = 0 -> no backfilled group (only the two test rows inserted above exist)
    const none = await sql`SELECT lot_number FROM receiving_lot_groups WHERE wrr_item_id = ${legacy.unscanned} ORDER BY lot_number, destination`;
    expect(none.map((r) => r.lot_number)).toEqual(["DUP-1", "DUP-1"]);
  });

  it("makes wrr_items.lot_number nullable without dropping it", async () => {
    const [col] = await sql`
      SELECT is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'wrr_items' AND column_name = 'lot_number'`;
    expect(col.is_nullable).toBe("YES");
    await sql`INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, unit_cbm, uom)
      VALUES (${wrrId}, ${itemId}, NULL, 5, 0.5, 'CTN')`;
    // Legacy line still reads with its lot number.
    const [row] = await sql`SELECT lot_number FROM wrr_items WHERE id = ${legacy.store}`;
    expect(row.lot_number).toBe("LOT-STORE");
  });

  it("RLS: warehouse staff can read groups; users without receiving access and party users cannot", async () => {
    const staff = await asUser(STAFF_ID, (tx) => tx`SELECT id FROM receiving_lot_groups`);
    expect(staff.length).toBeGreaterThanOrEqual(2);

    const nobody = await asUser(NOBODY_ID, (tx) => tx`SELECT id FROM receiving_lot_groups`);
    expect(nobody).toHaveLength(0);

    // party_user is scoped to a DIFFERENT party than the WRR's vendor.
    const partyUser = await asUser(PARTY_USER_ID, (tx) => tx`SELECT id FROM receiving_lot_groups`);
    expect(partyUser).toHaveLength(0);
  });

  it("RLS: only receiving.confirm holders can insert, and not once the line is committed", async () => {
    await expect(
      asUser(NOBODY_ID, (tx) =>
        tx`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
          VALUES (${legacy.unscanned}, 'RLS-1', 1, 1, 'storage')`,
      ),
    ).rejects.toThrow(/row-level security|permission denied/i);

    const ok = await asUser(STAFF_ID, (tx) =>
      tx`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
        VALUES (${legacy.unscanned}, 'RLS-2', 1, 1, 'storage') RETURNING id`,
    );
    expect(ok).toHaveLength(1);

    await sql`UPDATE wrr_items SET committed_at = now() WHERE id = ${legacy.unscanned}`;
    await expect(
      asUser(STAFF_ID, (tx) =>
        tx`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
          VALUES (${legacy.unscanned}, 'RLS-3', 1, 1, 'storage')`,
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});
