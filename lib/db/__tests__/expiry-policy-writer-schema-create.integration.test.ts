// Real-Postgres verification for migration 0085_expiry_policy_writer_schema_create.sql.
//
// Traceability:
//   specs/01-core-data-model/tasks.md — "Material expiry policy amendment
//     (2026-11-04)", open item: "Complete applicable runtime migration,
//     real-Postgres/RLS ... verification".
//   specs/00-steering/material-expiry-policy-amendment.md — T2 (policy and
//     evidence foundation, real-Postgres tests required) and the Real
//     PostgreSQL verification row ("Actual migration chain/backfill and RLS").
//   specs/00-steering/revision-log.md (2026-08-08) — precedent: an
//     `ALTER ... OWNER TO <nologin role>` on hosted Supabase (postgres is
//     NOSUPERUSER CREATEROLE) fails with "permission denied for schema public"
//     unless the new owner holds CREATE on that schema; the privileged owner
//     role must stay NOLOGIN and unreachable from authenticated/anon.
//
// 0076_material_expiry_policy.sql reassigns nine functions to
// `expiry_policy_writer` but never grants it CREATE on schema public. 0085
// must add that grant idempotently, guarded on the role existing.
//
// Requires TEST_DATABASE_URL or DATABASE_URL pointing at a DISPOSABLE Postgres
// (this file drops the public/auth/rbac_internal schemas). Skipped otherwise.
// Superuser is acceptable here; the non-superuser replay proof is separate.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postgres, { type Sql } from "postgres";

const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const hasLiveDb = connectionString.length > 0;

const REPO_ROOT = path.resolve(__dirname, "../../..");
const MIGRATIONS_DIR = path.join(REPO_ROOT, "supabase/migrations");
const LOCAL_STUB = path.join(REPO_ROOT, "supabase/tests/local-stub.sql");
const TARGET = "0085_expiry_policy_writer_schema_create.sql";
const ROLE = "expiry_policy_writer";

describe.skipIf(!hasLiveDb)("0085_expiry_policy_writer_schema_create (real Postgres)", () => {
  let sql: Sql;

  beforeAll(async () => {
    sql = postgres(connectionString, { prepare: false, max: 1, onnotice: () => {} });
    await sql.unsafe(`DROP SCHEMA IF EXISTS public CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS auth CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS rbac_internal CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS offline_internal CASCADE`);
    await sql.unsafe(`DROP SCHEMA IF EXISTS storage CASCADE`);
    await sql.unsafe(`CREATE SCHEMA public`);

    // Supabase-provided schemas/roles for vanilla Postgres (local only).
    await sql.unsafe(readFileSync(LOCAL_STUB, "utf8"));
    await sql.unsafe(`
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
      $$`);
    await sql.unsafe(
      `CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$`,
    );
    await sql.unsafe(`CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY)`);

    const all = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of all) {
      const contents = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      try {
        await sql.unsafe(contents);
      } catch (err) {
        throw new Error(`Migration ${file} failed to apply: ${(err as Error).message}`);
      }
    }
  }, 120_000);

  afterAll(async () => {
    await sql?.end();
  });

  it("01 material-expiry amendment (T2 / real-Postgres migration chain): expiry_policy_writer holds CREATE on schema public so 0076's OWNER TO reassignments replay on hosted Supabase", async () => {
    const [row] = await sql`
      SELECT has_schema_privilege(${ROLE}, 'public', 'CREATE') AS can_create`;
    expect(row.can_create).toBe(true);
  });

  it("01 material-expiry amendment (02 §7.2 owner-role invariant): expiry_policy_writer stays NOLOGIN", async () => {
    const [row] = await sql`SELECT rolcanlogin FROM pg_roles WHERE rolname = ${ROLE}`;
    expect(row).toBeDefined();
    expect(row.rolcanlogin).toBe(false);
  });

  it("01 material-expiry amendment (02 §7.2 owner-role invariant): expiry_policy_writer is not reachable from authenticated or anon", async () => {
    const [row] = await sql`
      SELECT pg_has_role('authenticated', ${ROLE}, 'MEMBER') AS via_authenticated,
             pg_has_role('anon', ${ROLE}, 'MEMBER') AS via_anon`;
    expect(row.via_authenticated).toBe(false);
    expect(row.via_anon).toBe(false);
  });

  it("01 material-expiry amendment (T2 / real-Postgres migration chain): 0085 is idempotent — re-applying it raises no error", async () => {
    const target = path.join(MIGRATIONS_DIR, TARGET);
    expect(existsSync(target), `${TARGET} must exist`).toBe(true);
    await expect(sql.unsafe(readFileSync(target, "utf8"))).resolves.toBeDefined();
    const [row] = await sql`
      SELECT has_schema_privilege(${ROLE}, 'public', 'CREATE') AS can_create`;
    expect(row.can_create).toBe(true);
  });
});
