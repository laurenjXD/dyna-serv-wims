#!/usr/bin/env bash
# Applies the WHOLE migration chain, 0001 through 0093, as a NON-superuser
# postgres role (NOSUPERUSER CREATEROLE BYPASSRLS), the shape of Supabase's
# hosted postgres role, then re-applies 0087-0093 once more.
#
# Covers the Phase 1 follow-ups 0087-0093: each must deploy on hosted, and the
# SECURITY DEFINER guards they create or replace must end up owned by a
# superuser or BYPASSRLS role (their own deploy-time assertions raise
# otherwise). A superuser skips ownership and schema-CREATE checks, so the
# vitest suites (superuser connection) cannot show this.
#
# Supabase-provided objects (local-stub.sql: storage tables, auth schema) are
# created by the cluster superuser and handed to stand-in owner roles that
# postgres is a member of, as on hosted (postgres is not their owner there
# either). auth.uid()/auth.jwt() and auth.users are created the same way.
#
# LOCAL DISPOSABLE CLUSTER ONLY. Creates its own throwaway cluster whose
# bootstrap superuser is cluster_admin. Run as an OS user that may run initdb:
#   su postgres -c "bash /path/to/repo/supabase/tests/0087-0093-hosted-shape-apply.sh [port]"
# Exit status 0 means every check passed.

set -euo pipefail

PORT="${1:-55462}"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIGRATIONS="$REPO/supabase/migrations"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/wims-0087-hosted-XXXXXX")"

cleanup() {
  "$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

as_admin() { "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U cluster_admin -v ON_ERROR_STOP=1 -Atq "$@"; }
as_pg()    { "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres      -v ON_ERROR_STOP=1 -Atq "$@"; }

"$PGBIN/initdb" -D "$WORK/data" -U cluster_admin --auth=trust >/dev/null
"$PGBIN/pg_ctl" -D "$WORK/data" -l "$WORK/log" -w \
  -o "-p $PORT -k $WORK -c listen_addresses=127.0.0.1" start >/dev/null

as_admin -d postgres >/dev/null <<'SQL'
CREATE ROLE postgres LOGIN NOSUPERUSER CREATEROLE CREATEDB BYPASSRLS;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE supabase_storage_admin NOLOGIN;
CREATE ROLE supabase_auth_admin NOLOGIN;
GRANT supabase_storage_admin, supabase_auth_admin, authenticated, anon, service_role TO postgres;
CREATE DATABASE wims OWNER postgres;
SQL

as_admin -d wims -f "$REPO/supabase/tests/local-stub.sql" >/dev/null
as_admin -d wims >/dev/null <<'SQL'
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
ALTER SCHEMA auth OWNER TO supabase_auth_admin;
ALTER FUNCTION auth.uid() OWNER TO supabase_auth_admin;
ALTER FUNCTION auth.jwt() OWNER TO supabase_auth_admin;
ALTER TABLE auth.users OWNER TO supabase_auth_admin;
ALTER SCHEMA storage OWNER TO supabase_storage_admin;
ALTER TABLE storage.buckets OWNER TO supabase_storage_admin;
ALTER TABLE storage.objects OWNER TO supabase_storage_admin;
ALTER FUNCTION storage.foldername(text) OWNER TO supabase_storage_admin;
-- public is owned by pg_database_owner (= postgres here), as on hosted.
SQL

echo "postgres role: $(as_admin -d postgres -c "SELECT 'superuser=' || rolsuper || ' createrole=' || rolcreaterole || ' bypassrls=' || rolbypassrls FROM pg_roles WHERE rolname = 'postgres'")"

FAIL=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1"; FAIL=1; }

for f in $(ls "$MIGRATIONS"/*.sql | xargs -n1 basename | LC_ALL=C sort); do
  if ! out="$(as_pg -d wims -f "$MIGRATIONS/$f" 2>&1)"; then
    echo "$out" | grep -m3 ERROR || echo "$out" | tail -3
    fail "chain applies as non-superuser postgres: stopped at $f"
    exit 1
  fi
done
pass "chain 0001-$(ls "$MIGRATIONS"/*.sql | xargs -n1 basename | LC_ALL=C sort | tail -1 | cut -c1-4) applies as non-superuser postgres"

for f in $(ls "$MIGRATIONS"/*.sql | xargs -n1 basename | LC_ALL=C sort | grep -E '^00(8[7-9]|9[0-3])_'); do
  if out="$(as_pg -d wims -f "$MIGRATIONS/$f" 2>&1)"; then
    pass "$f re-applies as non-superuser postgres"
  else
    echo "$out" | grep -m3 ERROR
    fail "$f re-applies as non-superuser postgres"
  fi
done

check() { # name, sql returning 't'
  local got
  got="$(as_pg -d wims -c "$2" 2>&1 | tail -n1)" || true
  if [[ "$got" == "t" ]]; then pass "$1"; else fail "$1 (got: $got)"; fi
}

check "0089/0090/0091/0092: definer guards are SECURITY DEFINER, owned by a BYPASSRLS/superuser role, search_path='' and not executable by PUBLIC/anon/authenticated" "
SELECT bool_and(p.prosecdef AND (r.rolsuper OR r.rolbypassrls)
  AND p.proconfig @> ARRAY['search_path=\"\"']
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')) AND count(*) = 6
FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner
WHERE p.oid IN ('public.carton_status_history_insert_guard()'::regprocedure,
                'public.carton_status_history_status_check()'::regprocedure,
                'public.inventory_units_status_baseline_capture()'::regprocedure,
                'public.inspection_cases_held_quantity_guard()'::regprocedure,
                'public.carton_breakout_events_insert_guard()'::regprocedure,
                'public.locations_zone_change_guard()'::regprocedure)"

check "0089: carton_status_tx_baselines has RLS forced and no privileges for API roles" "
SELECT c.relrowsecurity AND c.relforcerowsecurity
   AND NOT has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
FROM pg_class c WHERE c.oid = 'public.carton_status_tx_baselines'::regclass"

check "0089 (R14): as non-superuser postgres, the commit-time check (run with SET CONSTRAINTS IMMEDIATE, rolled back) accepts a matching row for a changed unit and refuses a row naming another status" "
DO \$\$
DECLARE i uuid; l uuid; b uuid; loc uuid; u uuid; c text;
BEGIN
  INSERT INTO public.items (code, name, barcode, volume_cbm, spq) VALUES ('HS-0089', 'HS 0089', 'BC-HS-0089', 0.5, 10) RETURNING id INTO i;
  INSERT INTO public.migration_batches (organization_name, flow_type, profile_key, opening_date, source_file_name, source_file_hash, uploaded_by_user_id)
  VALUES ('HS', 'vmi', 'hs', current_date, 'hs.csv', 'hs-0089', gen_random_uuid()) RETURNING id INTO b;
  INSERT INTO public.lots (lot_number, item_id, flow_type, migration_batch_id) VALUES ('HS-LOT-89', i, 'vmi', b) RETURNING id INTO l;
  SELECT id INTO loc FROM public.locations WHERE zone = 'storage' AND is_active ORDER BY id LIMIT 1;
  INSERT INTO public.inventory_units (unit_id, unit_index, migration_batch_id, lot_id, location_id, carton_id, status)
  VALUES (gen_random_uuid(), 1, b, l, loc, 'HS-CTN-89', 'available') RETURNING id, carton_id INTO u, c;
  UPDATE public.inventory_units SET status = 'quarantined' WHERE id = u;
  INSERT INTO public.carton_status_history (inventory_unit_id, carton_id, previous_status, new_status, changed_by_user_id)
  VALUES (u, c, 'available', 'quarantined', gen_random_uuid());
  SET CONSTRAINTS public.carton_status_history_status_matches_unit IMMEDIATE;
  SET CONSTRAINTS public.carton_status_history_status_matches_unit DEFERRED;
  BEGIN
    INSERT INTO public.carton_status_history (inventory_unit_id, carton_id, previous_status, new_status, changed_by_user_id)
    VALUES (u, c, 'available', 'dispatched', gen_random_uuid());
    SET CONSTRAINTS public.carton_status_history_status_matches_unit IMMEDIATE;
    RAISE EXCEPTION 'HS: forged row not refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE EXCEPTION 'HS-ROLLBACK';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'HS-ROLLBACK' THEN RAISE; END IF;
END \$\$;
SELECT true"

check "0091: invoker sample guard is not executable by API roles" "
SELECT NOT has_function_privilege('authenticated', 'public.carton_breakout_events_sample_read_guard()', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.carton_breakout_events_sample_read_guard()', 'EXECUTE')"

check "0087: three capability keys seeded to every receiving.confirm holder" "
SELECT count(*) = 0 FROM role_permissions rp JOIN permissions s ON s.id = rp.permission_id AND s.resource = 'receiving' AND s.action = 'confirm'
CROSS JOIN (VALUES ('pallets','split'), ('pallets','combine'), ('cartons','breakout')) k(res, act)
WHERE NOT EXISTS (SELECT 1 FROM role_permissions rp2 JOIN permissions p2 ON p2.id = rp2.permission_id
  WHERE rp2.role_id = rp.role_id AND rp2.scope_kind = rp.scope_kind AND p2.resource = k.res AND p2.action = k.act)"

check "0088: label constraints validated on the repo chain" "
SELECT bool_and(convalidated) AND count(*) = 2 FROM pg_constraint
WHERE conrelid = 'public.locations'::regclass AND conname IN ('locations_label_trimmed', 'locations_label_no_control_chars')"

check "0089: carton_status_history insert guard enforced for the non-superuser postgres (BYPASSRLS) session" "
DO \$\$ BEGIN
  INSERT INTO carton_status_history (inventory_unit_id, carton_id, new_status, changed_by_user_id)
  VALUES (gen_random_uuid(), 'X', 'available', gen_random_uuid());
  RAISE EXCEPTION 'not rejected';
EXCEPTION WHEN check_violation THEN NULL; END \$\$;
SELECT true"

# 0092: with a plain (non-BYPASSRLS) owner that DOES hold SELECT on pallets and
# locations, FORCE RLS still hides every pallet from it. The 0092 guard must
# refuse with its own owner check; the 0079 body (control) must let the
# deactivation of an occupied location through - the fail-open being fixed.
# Everything runs in one transaction that is rolled back.
check_stdin() { # name; SQL on stdin must print 't' last
  local got
  got="$(as_pg -d wims 2>&1 | tail -n1)" || true
  if [[ "$got" == "t" ]]; then pass "$1"; else fail "$1 (got: $got)"; fi
}

check_stdin "0092: plain owner with SELECT on pallets/locations: the 0092 guard refuses with its owner check; control: the 0079 body lets an occupied location be deactivated" <<'SQL'
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE i uuid; l uuid; loc uuid; b uuid;
BEGIN
  INSERT INTO public.items (code, name, barcode, volume_cbm, spq) VALUES ('HS-0092', 'HS 0092', 'BC-HS-0092', 0.5, 10) RETURNING id INTO i;
  -- lots_one_source_check (004901): a lot needs a WRR line or a migration batch.
  INSERT INTO public.migration_batches (organization_name, flow_type, profile_key, opening_date, source_file_name, source_file_hash, uploaded_by_user_id)
  VALUES ('HS', 'vmi', 'hs', current_date, 'hs.csv', 'hs-0092', gen_random_uuid()) RETURNING id INTO b;
  INSERT INTO public.lots (lot_number, item_id, flow_type, migration_batch_id) VALUES ('HS-LOT', i, 'vmi', b) RETURNING id INTO l;
  SELECT id INTO loc FROM public.locations WHERE zone = 'storage' AND is_active ORDER BY id LIMIT 1;
  INSERT INTO public.pallets (pallet_id, item_id, lot_number, lot_id, carton_count, location_id)
  VALUES ('HS-PLT-0092', i, 'HS-LOT', l, 1, loc);
  PERFORM set_config('hs.loc', loc::text, true);
END $$;
-- Fixture control: under its real (BYPASSRLS) owner the guard sees the pallet and refuses.
DO $$
BEGIN
  UPDATE public.locations SET is_active = false WHERE id = current_setting('hs.loc')::uuid;
  RAISE EXCEPTION 'HS: fixture pallet not seen by the guard under its real owner';
EXCEPTION WHEN restrict_violation THEN NULL;
END $$;
CREATE ROLE fu_hs_plain NOLOGIN NOBYPASSRLS;
GRANT fu_hs_plain TO postgres;
GRANT CREATE, USAGE ON SCHEMA public TO fu_hs_plain;
GRANT SELECT ON public.pallets, public.locations TO fu_hs_plain;
ALTER FUNCTION public.locations_zone_change_guard() OWNER TO fu_hs_plain;
-- 0092 body: refused by the owner check (not by a missing privilege).
DO $$
BEGIN
  UPDATE public.locations SET is_active = false WHERE id = current_setting('hs.loc')::uuid;
  RAISE EXCEPTION 'HS: 0092 guard did not refuse';
EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM !~ 'owner cannot read all pallets' THEN
    RAISE EXCEPTION 'HS: refused for another reason: %', SQLERRM;
  END IF;
END $$;
-- Control: the 0079 body under the same owner fails open.
CREATE OR REPLACE FUNCTION public.locations_zone_change_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF NEW.zone IS DISTINCT FROM OLD.zone
     AND EXISTS (SELECT 1 FROM public.pallets p WHERE p.location_id = OLD.id AND p.status = 'active') THEN
    RAISE EXCEPTION 'location zone cannot change while an active pallet is located there' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.is_active AND NOT NEW.is_active
     AND EXISTS (SELECT 1 FROM public.pallets p WHERE p.location_id = OLD.id AND p.status = 'active') THEN
    RAISE EXCEPTION 'location cannot be deactivated while an active pallet is located there; move the pallets out first' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $f$;
UPDATE public.locations SET is_active = false WHERE id = current_setting('hs.loc')::uuid;
DO $$
BEGIN
  IF (SELECT is_active FROM public.locations WHERE id = current_setting('hs.loc')::uuid) THEN
    RAISE EXCEPTION 'HS: control did not fail open - the 0079 body refused too, so this check proves nothing';
  END IF;
END $$;
ROLLBACK;
SELECT true;
SQL

check "0093: audit_log has exactly two INSERT policies, each pinned to its writer action" "
SELECT count(*) = 2
   AND bool_and(CASE policyname
     WHEN 'audit_log_insert_trading_price_override' THEN with_check ~ 'trading_price_override' AND with_check ~ 'trading_invoice_lines'
     WHEN 'audit_log_insert_pick_list_shortage' THEN with_check ~ 'pick_list_shortage_reported' AND with_check ~ 'pick_list_item'
     ELSE false END)
FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_log' AND cmd = 'INSERT'"

if [[ "$FAIL" -eq 0 ]]; then echo "RESULT: all checks passed"; else echo "RESULT: failures above"; fi
exit "$FAIL"
