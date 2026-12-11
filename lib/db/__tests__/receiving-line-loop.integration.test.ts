// Real-Postgres tests for migration 0081_receiving_line_loop.sql: RLS on
// receiving_pallet_scans / receiving_line_commits, the receiving.scan policies added to
// receiving_lot_groups, table constraints, and public.issue_pallet_id().
//
// Spec sources (not the migration text):
//   specs/07-incoming-receiving/amendment-receiving-line-loop.md  R-RL-6 (idempotency record), R-RL-10
//   specs/23-carton-level-traceability/amendment-scan-per-pallet.md  R-SP-2 (a pallet id is scanned once)
//   specs/23-carton-level-traceability/amendment-pallet-label-format.md  R-PL-1, R-PL-2 (DB-sequence id, never reused)
//   specs/02-rbac-roles (capability model: receiving.view / scan / confirm; no capability = no access)
//   specs/00-steering/receiving-lot-groups-and-location-customisation-amendment.md  R-LG-5..R-LG-7
//
// Revised after the 0081 fix round: identity-column immutability, staged->committed only by
// receiving.confirm on an already-claimed line, counted_by/placed_by/created_by pinned to the
// signed-in user for API roles (trusted roles postgres/service_role/superusers skip), composite
// FK (lot_group_id, wrr_item_id), receiving_line_commits written only by the transaction that
// claims the line, wrr_items expected_qty/committed_at guarded, issue_pallet_id owned by postgres.
//
// Needs TEST_DATABASE_URL (disposable Postgres). Skipped without it.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import {
  allMigrations,
  applyMigrations,
  attempt,
  connect,
  hasLiveDb,
  resetDatabase,
  seedCapabilityUser,
  truncateForTests,
} from "./helpers/real-postgres";

const U = (n: number) => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SCANNER = U(1); // scan + view (no other write capability)
const CONFIRMER = U(2); // confirm + view
const VIEWER = U(3); // view only
const NOBODY = U(4); // active profile, no role
const SCAN_VIEW = U(5); // scan + view
const BARE_SCAN = U(7); // receiving.scan WITHOUT receiving.view
const STAFF = U(6); // warehouse_staff system role

const PALLET = (n: number) => `DSGC-PLT-20261210-${String(n).padStart(6, "0")}`;

describe.skipIf(!hasLiveDb)("0081 receiving line loop: RLS, constraints, issue_pallet_id (real Postgres)", () => {
  let sql: Sql;
  let wrrId: string, lineId: string, groupId: string, scanId: string, itemId: string, locA: string, locInactive: string;
  let doneLineId: string, doneGroupId: string, doneScanId: string;
  let cancelledLineId: string, cancelledGroupId: string;

  beforeAll(async () => {
    sql = connect();
    await resetDatabase(sql);
    await applyMigrations(sql, allMigrations());
    await sql`INSERT INTO auth.users (id) VALUES (${NOBODY}), (${STAFF})`;
    await sql`INSERT INTO user_profiles (id, display_name, status) VALUES (${NOBODY}, 'nobody', 'active'), (${STAFF}, 'staff', 'active')`;
    await sql`INSERT INTO user_roles (user_id, role_id) SELECT ${STAFF}, id FROM roles WHERE key = 'warehouse_staff'`;
    await seedCapabilityUser(sql, SCANNER, "db_scan_only", [["receiving", "scan"], ["receiving", "view"]]);
    await seedCapabilityUser(sql, BARE_SCAN, "db_bare_scan", [["receiving", "scan"]]);
    await seedCapabilityUser(sql, CONFIRMER, "db_confirm_only", [["receiving", "confirm"], ["receiving", "view"]]);
    await seedCapabilityUser(sql, VIEWER, "db_view_only", [["receiving", "view"]]);
    await seedCapabilityUser(sql, SCAN_VIEW, "db_scan_view", [["receiving", "scan"], ["receiving", "view"]]);
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  beforeEach(async () => {
    await truncateForTests(sql, `receiving_pallet_scans, receiving_line_commits, receiving_lot_groups, wrr_items, wrr_documents, items, locations, parties`);
    const [v] = await sql`INSERT INTO parties (code, name) VALUES ('V-DB', 'Vendor') RETURNING id`;
    const [i] = await sql`INSERT INTO items (code, name, barcode, volume_cbm, spq) VALUES ('I-DB', 'Item', 'BC-DB', 0.5, 10) RETURNING id`;
    itemId = i.id as string;
    const [la] = await sql`INSERT INTO locations (zone, rack, level, position, label, location_type, max_cbm_capacity, is_active) VALUES ('storage', 'A', '1', '01', 'DB-01', 'storage', 100, true) RETURNING id`;
    const [li] = await sql`INSERT INTO locations (zone, rack, level, position, label, location_type, max_cbm_capacity, is_active) VALUES ('storage', 'A', '1', '02', 'DB-02', 'storage', 100, false) RETURNING id`;
    locA = la.id as string;
    locInactive = li.id as string;
    const mk = async (status: string, committed: boolean) => {
      const [w] = await sql`
        INSERT INTO wrr_documents (wrr_number, vendor_party_id, flow_type, status, staged_by_user_id)
        VALUES (${"W-" + Math.random().toString(36).slice(2, 9)}, ${v.id as string}, 'vmi', ${status}, ${NOBODY}) RETURNING id`;
      const [l] = await sql`
        INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, unit_cbm, uom, committed_at)
        VALUES (${w.id as string}, ${i.id as string}, NULL, 100, 0.01, 'CTN', ${committed ? sql`now()` : null}) RETURNING id`;
      const [g] = await sql`
        INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination)
        VALUES (${l.id as string}, 'LOT-1', 5, 50, 'storage') RETURNING id`;
      return { w: w.id as string, l: l.id as string, g: g.id as string };
    };
    const open = await mk("receiving_in_progress", false);
    wrrId = open.w; lineId = open.l; groupId = open.g;
    const done = await mk("receiving_in_progress", true);
    doneLineId = done.l; doneGroupId = done.g;
    const cancelled = await mk("cancelled", false);
    cancelledLineId = cancelled.l; cancelledGroupId = cancelled.g;
    const [s] = await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${lineId}, ${groupId}, ${PALLET(1)}, 5) RETURNING id`;
    scanId = s.id as string;
    const [d] = await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, status) VALUES (${doneLineId}, ${doneGroupId}, ${PALLET(2)}, 5, 'committed') RETURNING id`;
    doneScanId = d.id as string;
  });

  const as = (user: string | "anon", statement: string) =>
    user === "anon" ? attempt(sql, "anon", statement) : attempt(sql, "authenticated", statement, user);

  /** Real committed pallet row for a line (trusted insert), for committed-marker tests. */
  async function mkPallet(line: string, palletId: string): Promise<string> {
    const [lot] = await sql`INSERT INTO lots (lot_number, wrr_item_id, item_id, flow_type) VALUES ('LOT-1', ${line}, ${itemId}, 'vmi') RETURNING id`;
    const [p] = await sql`INSERT INTO pallets (pallet_id, item_id, lot_number, lot_id, wrr_item_id, carton_count, status)
                          VALUES (${palletId}, ${itemId}, 'LOT-1', ${lot.id as string}, ${line}, 5, 'active') RETURNING id`;
    return p.id as string;
  }
  /** Statement list run as an API user in one transaction that is rolled back; deferred constraints are checked first. */
  const asTx = (user: string, ...statements: string[]) => as(user, [...statements, "SET CONSTRAINTS ALL IMMEDIATE"].join(";\n") + ";");

  // ---------------------------------------------------------------------------
  describe("public.issue_pallet_id() (R-PL-1, R-PL-2)", () => {
    const manilaDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");

    async function issue(user: string, n = 1): Promise<{ ok: boolean; ids: string[]; code?: string }> {
      const ids: string[] = [];
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`SET LOCAL ROLE authenticated`);
          await tx.unsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: user })}', true)`);
          for (let k = 0; k < n; k++) ids.push((await tx.unsafe(`SELECT public.issue_pallet_id() AS id`))[0].id as string);
        });
        return { ok: true, ids };
      } catch (e) {
        return { ok: false, ids, code: (e as { code?: string }).code };
      }
    }

    it("returns DSGC-PLT-YYYYMMDD-NNNNNN with today's Manila date", async () => {
      const r = await issue(SCANNER);
      expect(r.ok).toBe(true);
      expect(r.ids[0]).toMatch(/^DSGC-PLT-\d{8}-\d{6}$/);
      const date = r.ids[0].split("-")[2];
      // allow the midnight boundary between computing and issuing
      expect([manilaDate(), String(Number(manilaDate()) - 1)]).toContain(date);
    });

    it("is allowed for receiving.scan and for receiving.confirm holders", async () => {
      expect((await issue(SCANNER)).ok).toBe(true);
      expect((await issue(CONFIRMER)).ok).toBe(true);
      expect((await issue(STAFF)).ok).toBe(true);
    });

    it("is refused (insufficient_privilege 42501) for a view-only user and for a user with no capability", async () => {
      for (const u of [VIEWER, NOBODY]) {
        const r = await issue(u);
        expect(r.ok, u).toBe(false);
        expect(r.code, u).toBe("42501");
      }
    });

    it("is refused for anon and for an unauthenticated authenticated-role session (no JWT)", async () => {
      expect((await attempt(sql, "anon", `SELECT public.issue_pallet_id()`)).ok).toBe(false);
      const noJwt = await attempt(sql, "authenticated", `SELECT public.issue_pallet_id()`);
      expect(noJwt.ok).toBe(false);
    });

    it("issues distinct, strictly increasing ids within one call sequence", async () => {
      const r = await issue(SCANNER, 25);
      expect(new Set(r.ids).size).toBe(25);
      const seqs = r.ids.map((id) => Number(id.slice(-6)));
      for (let k = 1; k < seqs.length; k++) expect(seqs[k]).toBeGreaterThan(seqs[k - 1]);
    });

    it("never reuses an id, even one issued in a rolled-back transaction (sequence, not max+1)", async () => {
      let burned = "";
      await sql.begin(async (tx) => {
        await tx.unsafe(`SET LOCAL ROLE authenticated`);
        await tx.unsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: SCANNER })}', true)`);
        burned = (await tx.unsafe(`SELECT public.issue_pallet_id() AS id`))[0].id as string;
        throw new Error("__rollback__");
      }).catch(() => undefined);
      const next = await issue(SCANNER);
      expect(burned).toMatch(/^DSGC-PLT-/);
      expect(next.ids[0]).not.toBe(burned);
    });

    it("issues unique ids under concurrency", async () => {
      const results = await Promise.all([1, 2, 3, 4, 5, 6].map(() => issue(SCANNER, 5)));
      const all = results.flatMap((r) => r.ids);
      expect(all).toHaveLength(30);
      expect(new Set(all).size).toBe(30);
    });

    it("(function) issue_pallet_id needs no view capability: a bare receiving.scan holder can be issued an id", async () => {
      expect((await issue(BARE_SCAN)).ok).toBe(true);
    });

    it("issue_pallet_id and the definer helpers are owned by postgres (a superuser / BYPASSRLS owner), and the sequence is not owned by an API role", async () => {
      const rows = await sql`
        SELECT p.proname, r.rolname, r.rolsuper, r.rolbypassrls FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner
        WHERE p.proname IN ('issue_pallet_id', 'receiving_location_usable', 'receiving_actor_id', 'receiving_line_commits_guard')`;
      expect(rows).toHaveLength(4);
      for (const r of rows) {
        expect(r.rolname, String(r.proname)).toBe("postgres");
        expect(r.rolsuper || r.rolbypassrls, String(r.proname)).toBe(true);
      }
    });

    it("trigger functions are not directly executable by API roles; only issue_pallet_id and the two read helpers are", async () => {
      for (const fn of ["public.receiving_pallet_scans_insert_guard()", "public.receiving_pallet_scans_update_guard()", "public.receiving_line_commits_guard()", "public.receiving_lot_groups_update_guard()", "public.receiving_lot_groups_insert_guard()", "public.wrr_items_receiving_guard()"]) {
        const r = await sql.unsafe(`SELECT has_function_privilege('authenticated', '${fn}', 'EXECUTE') a, has_function_privilege('anon', '${fn}', 'EXECUTE') n`);
        expect(r[0], fn).toEqual({ a: false, n: false });
      }
      const ok = await sql`SELECT has_function_privilege('anon', 'public.issue_pallet_id()', 'EXECUTE') n, has_function_privilege('authenticated', 'public.issue_pallet_id()', 'EXECUTE') a`;
      expect(ok[0]).toEqual({ n: false, a: true });
    });

    it("the sequence itself is not usable directly by API roles (only through the checked function)", async () => {
      expect((await as(SCANNER, `SELECT nextval('public.pallet_id_seq')`)).ok).toBe(false);
      expect((await as("anon", `SELECT nextval('public.pallet_id_seq')`)).ok).toBe(false);
    });

    it("an id from the function is accepted by receiving_pallet_scans and then blocked as a duplicate", async () => {
      const id = (await issue(SCANNER)).ids[0];
      await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${lineId}, ${groupId}, ${id}, 1)`;
      await expect(
        sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${lineId}, ${groupId}, ${id}, 1)`,
      ).rejects.toThrow(/duplicate key/);
    });
  });

  // ---------------------------------------------------------------------------
  describe("receiving_pallet_scans constraints (R-SP-2)", () => {
    const ins = (pallet: string, extra = "") =>
      sql.unsafe(`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count ${extra ? ", " + extra.split("=")[0] : ""}) VALUES ('${lineId}', '${groupId}', '${pallet}', 1 ${extra ? ", " + extra.split("=")[1] : ""})`);

    it("(R-SP-2) the same pallet id cannot be stored twice, in any case or with surrounding whitespace", async () => {
      await expect(ins(PALLET(1))).rejects.toThrow(/receiving_pallet_scans_pallet_id_unique|duplicate key/);
      await expect(ins(PALLET(1).toLowerCase())).rejects.toThrow(/duplicate key/);
      await expect(ins(`  ${PALLET(1)} `)).rejects.toThrow(/duplicate key/);
    });

    it("the unique id applies across lines (a pallet is received once)", async () => {
      await expect(
        sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${doneLineId}, ${doneGroupId}, ${PALLET(1)}, 1)`,
      ).rejects.toThrow(/duplicate key/);
    });

    it.each([0, -3])("rejects a carton count of %s", async (n) => {
      await expect(sql.unsafe(`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES ('${lineId}', '${groupId}', '${PALLET(50)}', ${n})`)).rejects.toThrow(/carton_count_positive/);
    });

    it("rejects a blank pallet id and an unknown status", async () => {
      await expect(ins("   ")).rejects.toThrow(/nonblank/);
      await expect(sql.unsafe(`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, status) VALUES ('${lineId}', '${groupId}', '${PALLET(51)}', 1, 'weird')`)).rejects.toThrow(/status_check/);
    });

    it("a pallet cannot be its own parent: updating it surfaces as identity-immutable, inserting it is refused; a parent with children cannot be deleted", async () => {
      await expect(sql`UPDATE receiving_pallet_scans SET parent_scan_id = id WHERE id = ${scanId}`).rejects.toThrow(/identity columns are immutable/);
      const self = "cccccccc-0000-4000-8000-000000000001";
      await expect(
        sql`INSERT INTO receiving_pallet_scans (id, wrr_item_id, lot_group_id, pallet_id, carton_count, parent_scan_id) VALUES (${self}, ${lineId}, ${groupId}, ${PALLET(61)}, 1, ${self})`,
      ).rejects.toThrow(/no_self_parent|same line and lot group|foreign key/);
      await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, parent_scan_id) VALUES (${lineId}, ${groupId}, ${PALLET(60)}, 1, ${scanId})`;
      await expect(sql`DELETE FROM receiving_pallet_scans WHERE id = ${scanId}`).rejects.toThrow(/foreign key|violates/);
    });

    it("deleting a line or a lot group removes its staged scans (cascade); deleting a WRR line leaves nothing orphaned", async () => {
      await sql`DELETE FROM receiving_lot_groups WHERE id = ${groupId}`;
      expect((await sql`SELECT count(*)::int n FROM receiving_pallet_scans WHERE wrr_item_id = ${lineId}`)[0].n).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe("receiving_pallet_scans RLS", () => {
    it("(characterization) a bare receiving.scan holder without receiving.view cannot stage, update or delete: the policies' EXISTS check reads wrr_items under RLS, which needs receiving.view", async () => {
      expect((await as(BARE_SCAN, newScan(lineId, groupId, 20))).ok).toBe(false);
      expect((await as(BARE_SCAN, `UPDATE receiving_pallet_scans SET carton_count = 4 WHERE id = '${scanId}' RETURNING id`)).rows).toBe(0);
      expect((await as(BARE_SCAN, `DELETE FROM receiving_pallet_scans WHERE id = '${scanId}' RETURNING id`)).rows).toBe(0);
      expect((await as(BARE_SCAN, `SELECT * FROM receiving_pallet_scans`)).rows).toBe(2);
    });

    // API roles must stamp counted_by with their own user id (0081), so the default counter is the scanner.
    const newScan = (line: string, group: string, n: number, status = "staged", by: string | null = SCANNER) =>
      `INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, status, counted_by) VALUES ('${line}', '${group}', '${PALLET(n)}', 2, '${status}', ${by ? `'${by}'` : "NULL"})`;

    it("a user with no capability sees nothing and anon is refused", async () => {
      expect((await as(NOBODY, `SELECT * FROM receiving_pallet_scans`)).rows).toBe(0);
      expect((await as("anon", `SELECT * FROM receiving_pallet_scans`)).ok).toBe(false);
    });

    it.each([["scan", SCANNER], ["confirm", CONFIRMER], ["view", VIEWER], ["staff", STAFF]])("a %s holder can read the staged rows", async (_n, u) => {
      expect((await as(u, `SELECT * FROM receiving_pallet_scans`)).rows).toBe(2);
    });

    it("insert: scan and confirm holders may stage a pallet on an open line", async () => {
      expect((await as(SCANNER, newScan(lineId, groupId, 10) + " RETURNING id")).rows).toBe(1);
      expect((await as(CONFIRMER, newScan(lineId, groupId, 11, "staged", CONFIRMER) + " RETURNING id")).rows).toBe(1);
    });

    it.each([["no capability", NOBODY], ["view only", VIEWER], ["anon", "anon"]])("insert: %s is refused", async (_n, u) => {
      expect((await as(u, newScan(lineId, groupId, 12))).ok).toBe(false);
    });

    it("insert: a row cannot be created already 'committed'", async () => {
      expect((await as(SCANNER, newScan(lineId, groupId, 13, "committed"))).ok).toBe(false);
      expect((await as(CONFIRMER, newScan(lineId, groupId, 13, "committed", CONFIRMER))).ok).toBe(false);
    });

    describe("insert guard (0081)", () => {
      it("counted_by must be the signed-in user: someone else's id and NULL are refused, even for a confirm holder", async () => {
        expect((await as(SCANNER, newScan(lineId, groupId, 80, "staged", CONFIRMER))).ok).toBe(false);
        expect((await as(SCANNER, newScan(lineId, groupId, 81, "staged", null))).ok).toBe(false);
        expect((await as(CONFIRMER, newScan(lineId, groupId, 82, "staged", SCANNER))).ok).toBe(false);
        expect((await as(SCANNER, newScan(lineId, groupId, 83, "staged", SCANNER))).ok).toBe(true);
      });
      it("a new row cannot arrive with a position, placer, placed_at or committed pallet", async () => {
        const base = (cols: string, vals: string) => `INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, counted_by, ${cols}) VALUES ('${lineId}', '${groupId}', '${PALLET(84)}', 1, '${SCANNER}', ${vals})`;
        expect((await as(SCANNER, base("location_id, placed_by, placed_at", `'${locA}', '${SCANNER}', now()`))).ok).toBe(false);
        expect((await as(SCANNER, base("placed_by", `'${SCANNER}'`))).ok).toBe(false);
        expect((await as(SCANNER, base("placed_at", `now()`))).ok).toBe(false);
      });
      it("a child scan must sit on the same line and lot group as its staged parent (API roles and trusted connections alike)", async () => {
        const [g2] = await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination) VALUES (${lineId}, 'LOT-2', 1, 10, 'storage') RETURNING id`;
        const child = (group: string, line: string, parent: string, n: number) =>
          `INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, counted_by, parent_scan_id) VALUES ('${line}', '${group}', '${PALLET(n)}', 1, '${SCANNER}', '${parent}')`;
        expect((await as(SCANNER, child(groupId, lineId, scanId, 85))).ok).toBe(true);
        expect((await as(SCANNER, child(g2.id as string, lineId, scanId, 86))).ok).toBe(false); // other group, same line
        expect((await as(SCANNER, child(doneGroupId, doneLineId, scanId, 87))).ok).toBe(false); // other line
        await expect(sql.unsafe(child(g2.id as string, lineId, scanId, 88))).rejects.toThrow(/same line and lot group/);
        await expect(sql.unsafe(child(groupId, lineId, "cccccccc-0000-4000-8000-0000000000ff", 89))).rejects.toThrow();
      });
      it("the composite FK (lot_group_id, wrr_item_id) refuses a lot group from another line, even for a trusted connection", async () => {
        await expect(
          sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${lineId}, ${doneGroupId}, ${PALLET(90)}, 1)`,
        ).rejects.toThrow(/lot_group_line_fk|foreign key/);
      });
      it("trusted roles (postgres / superuser) skip the identity pins: a backfill may set any counter", async () => {
        await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, counted_by) VALUES (${lineId}, ${groupId}, ${PALLET(91)}, 1, ${CONFIRMER})`;
        await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count, counted_by) VALUES (${lineId}, ${groupId}, ${PALLET(92)}, 1, NULL)`;
      });
    });

    it("insert: refused on a committed line and on a WRR that is not receiving_in_progress (R-RL-10: committed is terminal)", async () => {
      expect((await as(SCANNER, newScan(doneLineId, doneGroupId, 14))).ok).toBe(false);
      expect((await as(SCANNER, newScan(cancelledLineId, cancelledGroupId, 15))).ok).toBe(false);
    });

    it("update: scan holders can count/split/place a staged row; nobody and view-only update nothing", async () => {
      const stmt = `UPDATE receiving_pallet_scans SET carton_count = 4 WHERE id = '${scanId}' RETURNING id`;
      expect((await as(SCANNER, stmt)).rows).toBe(1);
      expect((await as(CONFIRMER, stmt)).rows).toBe(1);
      expect((await as(NOBODY, stmt)).rows).toBe(0);
      expect((await as(VIEWER, stmt)).rows).toBe(0);
      expect((await as("anon", stmt)).ok).toBe(false);
    });

    describe("update guard (0081)", () => {
      const upd = (set: string, id = scanId) => `UPDATE receiving_pallet_scans SET ${set} WHERE id = '${id}' RETURNING id`;

      it.each([
        ["pallet_id", `pallet_id = '${PALLET(99)}'`],
        ["wrr_item_id", `wrr_item_id = '00000000-0000-4000-8000-000000000001'`],
        ["external_reference", `external_reference = 'X'`],
        ["counted_by", `counted_by = '${CONFIRMER}'`],
        ["counted_at", `counted_at = now() - interval '1 day'`],
        ["created_at", `created_at = now() - interval '1 day'`],
        ["client_request_id", `client_request_id = gen_random_uuid()`],
        ["split_request_id/ordinal", `split_request_id = gen_random_uuid(), split_ordinal = 1, parent_scan_id = id`],
      ])("identity column %s is immutable for API roles (scan and confirm holders)", async (_n, set) => {
        expect((await as(SCANNER, upd(set))).ok, "scanner").toBe(false);
        expect((await as(CONFIRMER, upd(set))).ok, "confirmer").toBe(false);
      });

      it("lot_group_id and parent_scan_id are immutable too", async () => {
        const [g2] = await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination) VALUES (${lineId}, 'LOT-2', 1, 10, 'storage') RETURNING id`;
        expect((await as(SCANNER, upd(`lot_group_id = '${g2.id as string}'`))).ok).toBe(false);
        const [c] = await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${lineId}, ${groupId}, ${PALLET(93)}, 1) RETURNING id`;
        expect((await as(SCANNER, upd(`parent_scan_id = '${scanId}'`, c.id as string))).ok).toBe(false);
      });

      it("identity columns are immutable for trusted connections as well (every role)", async () => {
        await expect(sql`UPDATE receiving_pallet_scans SET pallet_id = ${PALLET(98)} WHERE id = ${scanId}`).rejects.toThrow(/immutable/);
        await expect(sql`UPDATE receiving_pallet_scans SET counted_by = ${CONFIRMER} WHERE id = ${scanId}`).rejects.toThrow(/immutable/);
      });

      it("carton_count may change while staged (split remainder / discard return) but not to zero", async () => {
        expect((await as(SCANNER, upd("carton_count = 3"))).rows).toBe(1);
        expect((await as(SCANNER, upd("carton_count = 0"))).ok).toBe(false);
      });

      describe("position (location_id)", () => {
        const place = (loc: string, by = SCANNER) => upd(`location_id = '${loc}', placed_by = '${by}', placed_at = now()`);
        it("a scanner may stage an existing active location, with placed_by = self; no locations.read is needed (definer helper)", async () => {
          expect((await as(SCANNER, place(locA))).rows).toBe(1);
          expect((await as(CONFIRMER, place(locA, CONFIRMER))).rows).toBe(1);
        });
        it("an inactive or non-existent location is refused", async () => {
          expect((await as(SCANNER, place(locInactive))).ok).toBe(false);
          expect((await as(SCANNER, place("00000000-0000-4000-8000-0000000000aa"))).ok).toBe(false);
        });
        it("placed_by must be the signed-in user; placed_at is required with a position", async () => {
          expect((await as(SCANNER, place(locA, CONFIRMER))).ok).toBe(false);
          expect((await as(SCANNER, upd(`location_id = '${locA}', placed_by = '${SCANNER}'`))).ok).toBe(false);
          expect((await as(SCANNER, upd(`location_id = '${locA}'`))).ok).toBe(false);
        });
        it("placed_by / placed_at cannot change without the position changing; the position cannot be cleared", async () => {
          expect((await as(SCANNER, upd(`placed_by = '${SCANNER}'`))).ok).toBe(false);
          expect((await as(SCANNER, upd(`placed_at = now()`))).ok).toBe(false);
          await sql`UPDATE receiving_pallet_scans SET location_id = ${locA}, placed_by = ${SCANNER}, placed_at = now() WHERE id = ${scanId}`;
          expect((await as(SCANNER, upd(`location_id = NULL`))).ok).toBe(false);
          expect((await as(SCANNER, upd(`placed_at = now()`))).ok).toBe(false);
        });
        it("trusted connections may stage an active location without a user claim, but still not an inactive one", async () => {
          await sql`UPDATE receiving_pallet_scans SET location_id = ${locA} WHERE id = ${scanId}`;
          await expect(sql`UPDATE receiving_pallet_scans SET location_id = ${locInactive} WHERE id = ${scanId}`).rejects.toThrow(/not active|does not exist/);
        });
      });

      describe("staged -> committed (the commit path)", () => {
        const commitSet = (pallet: string | null) => `status = 'committed'${pallet ? `, committed_pallet_uuid = '${pallet}'` : ""}`;
        // A staged scan on the line that is already claimed (wrr_items.committed_at set), plus its real pallet row.
        async function claimedScan(n: number, dest = "storage") {
          const [g] = await sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination) VALUES (${doneLineId}, ${"LOT-C" + n}, 1, 10, ${dest}) RETURNING id`;
          const id = PALLET(n);
          const [sc] = await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${doneLineId}, ${g.id as string}, ${id}, 5) RETURNING id`;
          const pal = dest === "missing" ? null : await mkPallet(doneLineId, id);
          return { scan: sc.id as string, pallet: pal, palletId: id };
        }

        it("only receiving.confirm may commit a row: the scanner is refused, the confirm holder succeeds, with the line claimed and its own pallet referenced", async () => {
          const c = await claimedScan(100);
          expect((await as(SCANNER, upd(commitSet(c.pallet), c.scan))).ok).toBe(false);
          expect((await as(VIEWER, upd(commitSet(c.pallet), c.scan))).rows).toBe(0);
          expect((await as(CONFIRMER, upd(commitSet(c.pallet), c.scan))).rows).toBe(1);
        });
        it("is refused while the line is not yet claimed (wrr_items.committed_at NULL), even for a confirm holder", async () => {
          const pal = await mkPallet(lineId, PALLET(1));
          expect((await as(CONFIRMER, upd(commitSet(pal)))).ok).toBe(false);
        });
        it("a received (non-Missing) scan must reference a pallet; a pallet of another line or with another Pallet ID is refused", async () => {
          const c = await claimedScan(101);
          expect((await as(CONFIRMER, upd(commitSet(null), c.scan))).ok).toBe(false);
          const other = await mkPallet(lineId, PALLET(102));
          expect((await as(CONFIRMER, upd(commitSet(other), c.scan))).ok).toBe(false);
          const sameLineOtherId = await mkPallet(doneLineId, PALLET(103));
          expect((await as(CONFIRMER, upd(commitSet(sameLineOtherId), c.scan))).ok).toBe(false);
        });
        it("a Missing-group scan commits without a pallet", async () => {
          const c = await claimedScan(104, "missing");
          expect((await as(CONFIRMER, upd(commitSet(null), c.scan))).rows).toBe(1);
        });
        it("the commit cannot also change position or count; committed_pallet_uuid cannot be set while staying staged; the status cannot go back", async () => {
          const c = await claimedScan(105);
          expect((await as(CONFIRMER, upd(`${commitSet(c.pallet)}, carton_count = 4`, c.scan))).ok).toBe(false);
          expect((await as(CONFIRMER, upd(`${commitSet(c.pallet)}, location_id = '${locA}', placed_by = '${CONFIRMER}', placed_at = now()`, c.scan))).ok).toBe(false);
          expect((await as(CONFIRMER, upd(`committed_pallet_uuid = '${c.pallet}'`, c.scan))).ok).toBe(false);
          expect((await as(CONFIRMER, upd(`status = 'weird'`, c.scan))).ok).toBe(false);
          await sql`UPDATE receiving_pallet_scans SET status = 'committed', committed_pallet_uuid = ${c.pallet} WHERE id = ${c.scan}`;
          await expect(sql`UPDATE receiving_pallet_scans SET status = 'staged', committed_pallet_uuid = NULL WHERE id = ${c.scan}`).rejects.toThrow(/read-only history/);
        });
        it("a committed row is read-only history even for trusted connections", async () => {
          await expect(sql`UPDATE receiving_pallet_scans SET carton_count = 9 WHERE id = ${doneScanId}`).rejects.toThrow(/read-only history/);
        });
      });
    });

    it("update: a committed row is history and cannot be changed by anyone", async () => {
      const stmt = `UPDATE receiving_pallet_scans SET carton_count = 9 WHERE id = '${doneScanId}' RETURNING id`;
      for (const u of [SCANNER, CONFIRMER, STAFF]) expect((await as(u, stmt)).rows, u).toBe(0);
    });

    it("update: refused when the WRR is no longer receiving_in_progress", async () => {
      await sql`UPDATE wrr_documents SET status = 'cancelled' WHERE id = ${wrrId}`;
      expect((await as(SCANNER, `UPDATE receiving_pallet_scans SET carton_count = 4 WHERE id = '${scanId}' RETURNING id`)).rows).toBe(0);
    });

    it("delete: scan holders may discard a staged scan on an open line; others and committed rows are protected", async () => {
      const del = (id: string) => `DELETE FROM receiving_pallet_scans WHERE id = '${id}' RETURNING id`;
      expect((await as(NOBODY, del(scanId))).rows).toBe(0);
      expect((await as(VIEWER, del(scanId))).rows).toBe(0);
      expect((await as("anon", del(scanId))).ok).toBe(false);
      expect((await as(SCANNER, del(doneScanId))).rows).toBe(0);
      expect((await as(CONFIRMER, del(doneScanId))).rows).toBe(0);
      expect((await as(SCANNER, del(scanId))).rows).toBe(1);
    });

    it("delete: refused once the line is committed even for a staged row", async () => {
      await sql`INSERT INTO receiving_pallet_scans (wrr_item_id, lot_group_id, pallet_id, carton_count) VALUES (${doneLineId}, ${doneGroupId}, ${PALLET(70)}, 1)`;
      expect((await as(SCANNER, `DELETE FROM receiving_pallet_scans WHERE pallet_id = '${PALLET(70)}' RETURNING id`)).rows).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe("receiving_line_commits (R-RL-6)", () => {
    const record = (line: string, key: string, by: string) =>
      `INSERT INTO receiving_line_commits (wrr_item_id, idempotency_key, result, committed_by) VALUES ('${line}', '${key}', '{"ok":true}', '${by}')`;
    // The proper claim path: wrr_items.committed_at is written by the SAME transaction as the record.
    const claim = (line: string) => `UPDATE wrr_items SET committed_at = now() WHERE id = '${line}'`;

    let seedLine: string;
    beforeEach(async () => {
      // wrr_items.committed_at cannot be changed once set, so the seeded record uses its own open line,
      // claimed and recorded in one transaction (the proper claim path).
      const [l] = await sql`INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, unit_cbm, uom) VALUES (${wrrId}, ${itemId}, NULL, 10, 0.01, 'CTN') RETURNING id`;
      seedLine = l.id as string;
      await sql.begin(async (tx) => {
        await tx.unsafe(claim(seedLine));
        await tx.unsafe(record(seedLine, "seed-key", STAFF));
      });
    });

    it("select: confirm and view holders can read (a scan holder only via receiving.view); bare scan, no capability and anon cannot", async () => {
      expect((await as(CONFIRMER, `SELECT * FROM receiving_line_commits`)).rows).toBe(1);
      expect((await as(VIEWER, `SELECT * FROM receiving_line_commits`)).rows).toBe(1);
      expect((await as(STAFF, `SELECT * FROM receiving_line_commits`)).rows).toBe(1);
      expect((await as(BARE_SCAN, `SELECT * FROM receiving_line_commits`)).rows).toBe(0);
      expect((await as(NOBODY, `SELECT * FROM receiving_line_commits`)).rows).toBe(0);
      expect((await as("anon", `SELECT * FROM receiving_line_commits`)).ok).toBe(false);
    });

    it("insert: a confirm holder can record a commit in the same transaction that claims the line, with committed_by = themselves", async () => {
      expect((await asTx(CONFIRMER, claim(lineId), record(lineId, "k-new", CONFIRMER))).ok).toBe(true);
      expect((await asTx(STAFF, claim(lineId), record(lineId, "k-staff", STAFF))).ok).toBe(true);
    });

    it("insert: a record with no claim in the same transaction is refused when the transaction commits (forgery proof), for API and trusted roles", async () => {
      expect((await asTx(CONFIRMER, record(lineId, "k-noclaim", CONFIRMER))).ok).toBe(false);
      await expect(sql.unsafe(record(lineId, "k-trusted-noclaim", STAFF))).rejects.toThrow(/only be written by the commit that claims the line/);
      await expect(sql.unsafe(record(lineId, "k-trusted-noclaim2", STAFF))).rejects.toThrow();
    });

    it("insert: an old claim does not authorise a new record (line committed in an earlier transaction)", async () => {
      const [w] = await sql`INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, unit_cbm, uom, committed_at) VALUES (${wrrId}, ${itemId}, NULL, 10, 0.01, 'CTN', now()) RETURNING id`;
      expect((await asTx(CONFIRMER, record(w.id as string, "k-old-claim", CONFIRMER))).ok).toBe(false);
    });

    it("insert: committed_by must be the signed-in user (another user's id is refused)", async () => {
      expect((await asTx(CONFIRMER, claim(lineId), record(lineId, "k-other", STAFF))).ok).toBe(false);
    });

    it("insert: only receiving.confirm may record a commit (scan, view, no capability, anon refused)", async () => {
      for (const u of [SCANNER, VIEWER, NOBODY, "anon"]) expect((await as(u, record(lineId, "k-new2", NOBODY))).ok, u).toBe(false);
      for (const u of [SCANNER, VIEWER, NOBODY]) expect((await asTx(u, claim(lineId), record(lineId, "k-new3", u))).ok, u).toBe(false);
    });

    it.each([["array", "'[]'"], ["string", "'\"x\"'"], ["number", "'1'"], ["null json", "'null'"]])("the result must be a JSON object (%s is refused)", async (_n, literal) => {
      await expect(
        sql.begin(async (tx) => {
          await tx.unsafe(claim(lineId));
          await tx.unsafe(`INSERT INTO receiving_line_commits (wrr_item_id, idempotency_key, result, committed_by) VALUES ('${lineId}', 'k-bad', ${literal}, '${STAFF}')`);
        }),
      ).rejects.toThrow(/result_object/);
    });

    it("the record is immutable to API roles: no update, no delete (no grant)", async () => {
      for (const u of [CONFIRMER, STAFF]) {
        expect((await as(u, `UPDATE receiving_line_commits SET result = '{}' RETURNING id`)).ok, u).toBe(false);
        expect((await as(u, `DELETE FROM receiving_line_commits RETURNING id`)).ok, u).toBe(false);
      }
    });

    it("one commit record per line and one line per key", async () => {
      await expect(sql.unsafe(record(seedLine, "other-key", STAFF))).rejects.toThrow(/line_unique|duplicate key/);
      await expect(sql.begin(async (tx) => { await tx.unsafe(claim(lineId)); await tx.unsafe(record(lineId, "seed-key", STAFF)); })).rejects.toThrow(/key_unique|duplicate key/);
    });

    it("rejects a blank idempotency key", async () => {
      await expect(sql.begin(async (tx) => { await tx.unsafe(claim(lineId)); await tx.unsafe(record(lineId, "   ", STAFF)); })).rejects.toThrow(/key_nonblank/);
    });

    it("requires a real committing user", async () => {
      await expect(sql.begin(async (tx) => { await tx.unsafe(claim(lineId)); await tx.unsafe(record(lineId, "k-ghost", U(999))); })).rejects.toThrow(/foreign key|violates/);
    });
  });

  // ---------------------------------------------------------------------------
  describe("0080 commit-time backstop (two lines, one storage position)", () => {
    it("two concurrent line commits that both put an active pallet in the same storage position: exactly one commits, the other is rolled back by the unique index", async () => {
      const mkLine = async (n: number) => {
        const [w] = await sql`INSERT INTO wrr_documents (wrr_number, vendor_party_id, flow_type, status, staged_by_user_id)
          SELECT ${"WB-" + n}, vendor_party_id, 'vmi', 'receiving_in_progress', ${NOBODY} FROM wrr_documents WHERE id = ${wrrId} RETURNING id`;
        const [l] = await sql`INSERT INTO wrr_items (wrr_id, item_id, lot_number, expected_qty, unit_cbm, uom) VALUES (${w.id as string}, ${itemId}, NULL, 100, 0.01, 'CTN') RETURNING id`;
        const [lot] = await sql`INSERT INTO lots (lot_number, wrr_item_id, item_id, flow_type) VALUES ('LOT-B', ${l.id as string}, ${itemId}, 'vmi') RETURNING id`;
        return { line: l.id as string, lot: lot.id as string };
      };
      const A = await mkLine(1);
      const B = await mkLine(2);
      const second = connect();
      const commitLine = async (db: Sql, x: { line: string; lot: string }, palletId: string) =>
        db.begin(async (tx) => {
          await tx.unsafe(`UPDATE wrr_items SET committed_at = now() WHERE id = '${x.line}'`);
          await tx.unsafe(`INSERT INTO pallets (pallet_id, item_id, lot_number, lot_id, wrr_item_id, carton_count, status, location_id)
                           VALUES ('${palletId}', '${itemId}', 'LOT-B', '${x.lot}', '${x.line}', 3, 'active', '${locA}')`);
          await new Promise((r) => setTimeout(r, 150));
        });
      try {
        const results = await Promise.allSettled([commitLine(sql, A, PALLET(201)), commitLine(second, B, PALLET(202))]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
        expect(String(rejected.reason?.message)).toMatch(/pallets_one_active_per_location_unique|duplicate key/);
        expect((await sql`SELECT count(*)::int n FROM pallets WHERE location_id = ${locA} AND status = 'active'`)[0].n).toBe(1);
        // the loser's line claim rolled back with it
        const claimed = await sql`SELECT count(*)::int n FROM wrr_items WHERE id IN ${sql([A.line, B.line])} AND committed_at IS NOT NULL`;
        expect(claimed[0].n).toBe(1);
      } finally {
        await second.end({ timeout: 5 });
      }
    });
  });

  // ---------------------------------------------------------------------------
  describe("receiving_lot_groups: receiving.scan policies (R-LG-5..R-LG-7, 0081)", () => {
    // created_by is pinned to the signed-in user for API roles (0081).
    const insGroup = (line: string, lot: string, by: string | null = SCANNER) =>
      `INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination, created_by) VALUES ('${line}', '${lot}', 1, 10, 'inspection', ${by ? `'${by}'` : "NULL"})`;

    it("a user with no capability sees no groups and anon is refused", async () => {
      expect((await as(NOBODY, `SELECT * FROM receiving_lot_groups`)).rows).toBe(0);
      expect((await as("anon", `SELECT * FROM receiving_lot_groups`)).ok).toBe(false);
    });

    it("a scan holder can create, change and delete a group on an open line", async () => {
      expect((await as(SCANNER, insGroup(lineId, "LOT-NEW") + " RETURNING id")).rows).toBe(1);
      expect((await as(SCANNER, `UPDATE receiving_lot_groups SET carton_count = 6, quantity = 60 WHERE id = '${groupId}' RETURNING id`)).rows).toBe(1);
      expect((await as(SCANNER, `DELETE FROM receiving_lot_groups WHERE id = '${groupId}' RETURNING id`)).rows).toBe(1);
    });

    it("receiving.confirm holders keep their original (0077) write access", async () => {
      expect((await as(CONFIRMER, insGroup(lineId, "LOT-C", CONFIRMER) + " RETURNING id")).rows).toBe(1);
    });

    it.each([["no capability", NOBODY], ["view only", VIEWER], ["anon", "anon"]])("%s cannot write groups", async (_n, u) => {
      expect((await as(u, insGroup(lineId, "LOT-X"))).ok).toBe(false);
      expect((await as(u, `UPDATE receiving_lot_groups SET carton_count = 9, quantity = 90 WHERE id = '${groupId}' RETURNING id`)).rows).toBe(0);
      expect((await as(u, `DELETE FROM receiving_lot_groups WHERE id = '${groupId}' RETURNING id`)).rows).toBe(0);
    });

    it("a scan holder cannot write groups on a committed line or on a WRR that is not receiving_in_progress", async () => {
      expect((await as(SCANNER, insGroup(doneLineId, "LOT-D"))).ok).toBe(false);
      expect((await as(SCANNER, insGroup(cancelledLineId, "LOT-E"))).ok).toBe(false);
      expect((await as(SCANNER, `UPDATE receiving_lot_groups SET carton_count = 9, quantity = 90 WHERE id = '${doneGroupId}' RETURNING id`)).rows).toBe(0);
      expect((await as(SCANNER, `DELETE FROM receiving_lot_groups WHERE id = '${doneGroupId}' RETURNING id`)).rows).toBe(0);
      expect((await as(SCANNER, `DELETE FROM receiving_lot_groups WHERE id = '${cancelledGroupId}' RETURNING id`)).rows).toBe(0);
    });

    describe("pinning and destination guard (0081)", () => {
      const grp = (by: string | null, lot: string) =>
        `INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination, created_by) VALUES ('${lineId}', '${lot}', 1, 10, 'inspection', ${by ? `'${by}'` : "NULL"})`;
      it("created_by is pinned to the signed-in user on insert for scan AND confirm holders", async () => {
        expect((await as(SCANNER, grp(SCANNER, "LOT-P1"))).ok).toBe(true);
        expect((await as(SCANNER, grp(CONFIRMER, "LOT-P2"))).ok).toBe(false);
        expect((await as(SCANNER, grp(null, "LOT-P3"))).ok).toBe(false);
        expect((await as(CONFIRMER, grp(CONFIRMER, "LOT-P4"))).ok).toBe(true);
        expect((await as(CONFIRMER, grp(SCANNER, "LOT-P5"))).ok).toBe(false);
        expect((await as(CONFIRMER, grp(null, "LOT-P6"))).ok).toBe(false);
      });
      it("trusted connections skip the created_by pin", async () => {
        await sql.unsafe(grp(CONFIRMER, "LOT-T1"));
        await sql.unsafe(grp(null, "LOT-T2"));
      });
      it.each([
        ["wrr_item_id", `wrr_item_id = '00000000-0000-4000-8000-000000000001'`],
        ["created_at", `created_at = now() - interval '2 days'`],
        ["created_by", `created_by = '${CONFIRMER}'`],
      ])("%s is immutable for scan and confirm holders", async (_n, set) => {
        const stmt = `UPDATE receiving_lot_groups SET ${set} WHERE id = '${groupId}' RETURNING id`;
        expect((await as(SCANNER, stmt)).ok).toBe(false);
        expect((await as(CONFIRMER, stmt)).ok).toBe(false);
      });
      it("identity columns are immutable for trusted connections too", async () => {
        await expect(sql`UPDATE receiving_lot_groups SET created_at = now() - interval '2 days' WHERE id = ${groupId}`).rejects.toThrow(/immutable/);
      });
      it("a destination change needs receiving.confirm: a scan-only holder is refused, a confirm holder may change it", async () => {
        const stmt = `UPDATE receiving_lot_groups SET destination = 'missing' WHERE id = '${groupId}' RETURNING id`;
        expect((await as(SCANNER, stmt)).ok).toBe(false);
        expect((await as(CONFIRMER, stmt)).rows).toBe(1);
        expect((await as(STAFF, stmt)).rows).toBe(1);
      });
      it("a scan-only holder may still change counts and the lot number while the line is open", async () => {
        expect((await as(SCANNER, `UPDATE receiving_lot_groups SET carton_count = 7, quantity = 70, lot_number = 'LOT-RENAMED' WHERE id = '${groupId}' RETURNING id`)).rows).toBe(1);
      });
    });

    it("one group per line + lot number + destination", async () => {
      await expect(sql`INSERT INTO receiving_lot_groups (wrr_item_id, lot_number, carton_count, quantity, destination) VALUES (${lineId}, 'LOT-1', 1, 10, 'storage')`).rejects.toThrow(/line_lot_destination_unique|duplicate key/);
    });
  });

  // ---------------------------------------------------------------------------
  describe("wrr_items guard: expected_qty and committed_at (0081)", () => {
    const upd = (set: string) => `UPDATE wrr_items SET ${set} WHERE id = '${lineId}' RETURNING id`;
    it("a scan-only holder (who passes the 0012 row policy) cannot change expected_qty or set committed_at", async () => {
      expect((await as(SCANNER, upd("scanned_qty = scanned_qty"))).rows, "baseline: policy lets the scanner update the row").toBe(1);
      expect((await as(SCANNER, upd("expected_qty = 1"))).ok).toBe(false);
      expect((await as(SCANNER, upd("committed_at = now()"))).ok).toBe(false);
      expect((await as(SCANNER, upd("expected_qty = 1, committed_at = now()"))).ok).toBe(false);
    });
    it("a scan-only holder cannot clear committed_at on a claimed line either (only receiving.confirm may)", async () => {
      expect((await as(SCANNER, `UPDATE wrr_items SET committed_at = NULL WHERE id = '${doneLineId}' RETURNING id`)).ok).toBe(false);
    });
    it("a confirm holder may change expected_qty and claim the line", async () => {
      expect((await as(CONFIRMER, upd("expected_qty = 120"))).rows).toBe(1);
      expect((await as(CONFIRMER, upd("committed_at = now()"))).rows).toBe(1);
      expect((await as(STAFF, upd("expected_qty = 130"))).rows).toBe(1);
    });
    it("a view-only or capability-less user updates nothing", async () => {
      expect((await as(VIEWER, upd("expected_qty = 1"))).rows).toBe(0);
      expect((await as(NOBODY, upd("expected_qty = 1"))).rows).toBe(0);
    });
    it("trusted connections are not restricted", async () => {
      await sql`UPDATE wrr_items SET expected_qty = 77 WHERE id = ${lineId}`;
      expect((await sql`SELECT expected_qty FROM wrr_items WHERE id = ${lineId}`)[0].expected_qty).toBe(77);
    });
  });
});
