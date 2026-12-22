// Real-Postgres checks for 0092_locations_zone_change_guard_fail_closed.sql.
//
// Requirement covered: R-PP-1, specs/23-carton-level-traceability/
//   amendment-one-pallet-per-position.md (one active pallet per storage
//   position). locations_zone_change_guard keeps pallets.location_zone true
//   for active pallets, which the R-PP-1 index depends on; gap-analysis
//   residual R1: it must not fail open if its owner loses BYPASSRLS.
// Requires TEST_DATABASE_URL.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { hasLiveDb, insertPallet, seedAuthUsers, seedPalletFixtures, type PalletFixtures } from "./helpers/real-postgres";
import { applyTarget, newStorageLocation, openChain, type Chain } from "./helpers/phase1-followups";

describe.skipIf(!hasLiveDb)("0092_locations_zone_change_guard_fail_closed (real Postgres)", () => {
  let chain: Chain;
  let sql: Sql;
  let fx: PalletFixtures;
  let occupied: string; // storage location holding an active pallet
  let empty: string; // storage location with no pallet

  /** Run statements in one transaction that is always rolled back; returns the first error message or "ok". */
  const inTx = async (...statements: string[]) => {
    try {
      await sql.begin(async (tx) => {
        for (const s of statements) await tx.unsafe(s);
        throw new Error("__ok__");
      });
    } catch (e) {
      return (e as Error).message === "__ok__" ? "ok" : (e as Error).message;
    }
    return "ok";
  };

  beforeAll(async () => {
    chain = await openChain(/^\d{4}_locations_zone_change_guard_fail_closed\.sql$/, "locations zone guard fail closed");
    sql = chain.sql;
    const [other] = await sql`INSERT INTO parties (code, name) VALUES ('P-0092', 'Other 0092') RETURNING id`;
    await seedAuthUsers(sql, other.id as string);
    fx = await seedPalletFixtures(sql, other.id as string);
    occupied = await newStorageLocation(sql, "L92");
    empty = await newStorageLocation(sql, "L92");
    await insertPallet(fx, { pallet_id: "PLT-0092-1", location_id: occupied }, sql);
    await sql.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fu_plain_owner') THEN
      CREATE ROLE fu_plain_owner NOLOGIN NOBYPASSRLS; END IF; END $$`);
    await applyTarget(chain);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("R-PP-1: the guard is SECURITY DEFINER, owned by a BYPASSRLS/superuser role, and not executable by API roles", async () => {
    const [f] = await sql`SELECT p.prosecdef, r.rolsuper OR r.rolbypassrls AS bypass,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec
      FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.oid = 'public.locations_zone_change_guard()'::regprocedure`;
    expect(f).toEqual({ prosecdef: true, bypass: true, auth_exec: false, anon_exec: false });
  });

  it("R-PP-1 unchanged with a correct owner: deactivating a location with an active pallet is rejected", async () => {
    expect(await inTx(`UPDATE locations SET is_active = false WHERE id = '${occupied}'`)).toMatch(/cannot be deactivated while an active pallet/);
  });

  it("R-PP-1 unchanged with a correct owner: deactivating an empty location is allowed", async () => {
    expect(await inTx(`UPDATE locations SET is_active = false WHERE id = '${empty}'`)).toBe("ok");
  });

  it("R-PP-1 fail closed: with a plain (non-BYPASSRLS) owner the deactivation of an occupied location is still rejected", async () => {
    const msg = await inTx(
      `ALTER FUNCTION public.locations_zone_change_guard() OWNER TO fu_plain_owner`,
      `UPDATE locations SET is_active = false WHERE id = '${occupied}'`,
    );
    expect(msg).toMatch(/owner cannot read all pallets/);
  });

  it("R-PP-1 fail closed: with a plain owner every zone / is_active change is refused, not silently allowed", async () => {
    const msg = await inTx(
      `ALTER FUNCTION public.locations_zone_change_guard() OWNER TO fu_plain_owner`,
      `UPDATE locations SET is_active = false WHERE id = '${empty}'`,
    );
    expect(msg).toMatch(/owner cannot read all pallets/);
  });
});
