#!/usr/bin/env bash
# Applies 0086_item_scan_mode_and_party_proof_requirement.sql as a NON-superuser
# postgres role, the shape of Supabase's hosted postgres role
# (NOSUPERUSER CREATEROLE BYPASSRLS).
#
# Requirement: specs/01-core-data-model/design.md "Reconciled schema — item scan
# mode and customer proof requirement", item 4 (the audit trigger must be
# deployable). A superuser skips the ALTER ... OWNER TO schema-CREATE check, so
# the vitest suite cannot catch this.
#
# Why a script and not the vitest harness: postgres must be a non-superuser
# role, which is cluster-wide, and an initdb bootstrap superuser cannot be one.
# This script creates its own throwaway cluster whose bootstrap superuser is
# cluster_admin, so postgres can be non-superuser without affecting any other
# cluster.
#
# LOCAL DISPOSABLE CLUSTER ONLY. Run as a non-root OS user that may run initdb:
#   su postgres -c "bash /path/to/repo/supabase/tests/0086-hosted-shape-apply.sh [port]"
# Exit status 0 means every check passed.

set -euo pipefail

PORT="${1:-55435}"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIGRATIONS="$REPO/supabase/migrations"
TARGET="0086_item_scan_mode_and_party_proof_requirement.sql"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/wims-0086-hosted-XXXXXX")"
ADMIN_USER="eeeeeeee-0086-4000-8000-0000000000a1"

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

# Hosted shape from the start: postgres is NOSUPERUSER CREATEROLE BYPASSRLS
# for the whole chain, not demoted afterwards. Until 2026-12-11 this bootstrap
# ran as superuser because a non-superuser chain stopped at 0076; that is no
# longer true (0076 is synced to the hosted copy, 0072 is fixed in place, and
# 0085 is in the chain), and every migration before the target now applies as
# non-superuser postgres. Supabase-provided objects (local-stub.sql, auth.uid,
# auth.jwt, auth.users) are created by the cluster superuser and handed to
# stand-in owner roles that postgres is a member of, as on hosted.
as_admin -d postgres >/dev/null <<'SQL'
CREATE ROLE postgres LOGIN NOSUPERUSER CREATEROLE CREATEDB BYPASSRLS;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE supabase_storage_admin NOLOGIN;
CREATE ROLE supabase_auth_admin NOLOGIN;
GRANT supabase_storage_admin, supabase_auth_admin, authenticated, anon, service_role TO postgres;
SQL

bootstrap() {
  local db="$1"
  as_admin -d postgres -c "CREATE DATABASE $db OWNER postgres"
  as_admin -d "$db" -f "$REPO/supabase/tests/local-stub.sql" >/dev/null
  as_admin -d "$db" >/dev/null <<'SQL'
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
SQL
  for f in $(ls "$MIGRATIONS"/*.sql | xargs -n1 basename | sort); do
    [[ "$f" < "$TARGET" ]] || continue
    as_pg -d "$db" -1 -f "$MIGRATIONS/$f" >/dev/null 2>&1 \
      || { echo "bootstrap: $f failed to apply as non-superuser postgres"; exit 1; }
  done
}

bootstrap wims_hosted_fixed
bootstrap wims_hosted_unfixed

echo "postgres role: $(as_admin -d postgres -c "SELECT 'superuser=' || rolsuper || ' createrole=' || rolcreaterole || ' bypassrls=' || rolbypassrls FROM pg_roles WHERE rolname = 'postgres'")"

FAIL=0
pass() { echo "PASS scan mode item 4: $1"; }
fail() { echo "FAIL scan mode item 4: $1"; FAIL=1; }

# Negative control: 0086 without the CREATE grant must fail the way the
# verifier reported, or this script is not testing the right thing.
grep -v '^GRANT CREATE ON SCHEMA public TO master_data_audit_writer;$' \
  "$MIGRATIONS/$TARGET" > "$WORK/unfixed.sql"
# Applied WITHOUT psql -1: the file's own BEGIN/COMMIT must make the failure atomic.
if out="$(as_pg -d wims_hosted_unfixed -f "$WORK/unfixed.sql" 2>&1)"; then
  fail "control: 0086 without GRANT CREATE applied as non-superuser (expected refusal)"
else
  echo "control output: $(echo "$out" | grep -m1 ERROR)"
  if echo "$out" | grep -q 'permission denied for schema public'; then
    pass "control: 0086 without GRANT CREATE is refused as non-superuser (permission denied for schema public)"
  else
    fail "control: refused for an unexpected reason"
  fi
fi
leftover="$(as_pg -d wims_hosted_unfixed -c "
  SELECT concat_ws(',',
    (SELECT string_agg(table_name || '.' || column_name, ',') FROM information_schema.columns
      WHERE table_schema = 'public' AND (table_name, column_name) IN
        (('items', 'scan_mode'), ('parties', 'proof_requirement'),
         ('pick_list_items', 'proof_level'), ('receiving_lot_groups', 'scan_mode'))),
    (SELECT string_agg(proname, ',') FROM pg_proc WHERE proname IN
        ('audit_item_scan_mode_change', 'audit_party_proof_requirement_change',
         'guard_pick_list_item_proof_level_immutable', 'guard_receiving_lot_group_scan_mode_immutable')),
    (SELECT string_agg(tgname, ',') FROM pg_trigger WHERE tgname IN
        ('items_scan_mode_audit', 'parties_proof_requirement_audit',
         'pick_list_items_proof_level_immutable', 'receiving_lot_groups_scan_mode_immutable')),
    (SELECT string_agg(rolname, ',') FROM pg_roles WHERE rolname = 'master_data_audit_writer'))" 2>&1)"
if [[ -z "$leftover" ]]; then
  pass "control: the failed apply (no psql -1) leaves no partial state: no new columns, functions, triggers or role"
else
  fail "control: the failed apply left partial state: $leftover"
fi

# The real file.
if out="$(as_pg -d wims_hosted_fixed -f "$MIGRATIONS/$TARGET" 2>&1)"; then
  pass "0086 applies as non-superuser postgres (NOSUPERUSER CREATEROLE BYPASSRLS)"
else
  echo "$out"
  fail "0086 does not apply as non-superuser postgres"
  exit 1
fi

check() { # name, sql returning 't' on success
  local got
  got="$(as_pg -d wims_hosted_fixed -c "$2" 2>&1 | tail -n1)" || true
  if [[ "$got" == "t" ]]; then pass "$1"; else fail "$1 (got: $got)"; fi
}

check "both audit trigger functions are SECURITY DEFINER and owned by master_data_audit_writer" \
  "SELECT count(*) = 2 FROM pg_proc WHERE proname IN ('audit_item_scan_mode_change', 'audit_party_proof_requirement_change')
     AND prosecdef AND pg_get_userbyid(proowner) = 'master_data_audit_writer'"

check "master_data_audit_writer no longer holds CREATE on public after the migration" \
  "SELECT NOT has_schema_privilege('master_data_audit_writer', 'public', 'CREATE')"

# With the CREATE grant revoked, the triggers still write audit rows for an
# authenticated items.manage / parties.manage user.
check "after the revoke, a scan_mode and a proof_requirement change by an authenticated administrator each write an audit_log row with actor_role administrator" "
BEGIN;
INSERT INTO auth.users (id) VALUES ('$ADMIN_USER');
INSERT INTO user_profiles (id, display_name, status) VALUES ('$ADMIN_USER', 'U-a1', 'active');
INSERT INTO user_roles (user_id, role_id) SELECT '$ADMIN_USER', id FROM roles WHERE key = 'administrator';
INSERT INTO items (code, name, barcode, volume_cbm, spq) VALUES ('I-HOST', 'Item', 'BC-HOST', 0.5, 10);
INSERT INTO parties (code, name) VALUES ('P-HOST', 'Party');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{\"sub\":\"$ADMIN_USER\"}', true);
UPDATE items SET scan_mode = 'carton' WHERE code = 'I-HOST';
UPDATE parties SET proof_requirement = 'carton' WHERE code = 'P-HOST';
RESET ROLE;
SELECT count(*) = 2 FROM audit_log WHERE actor_user_id = '$ADMIN_USER' AND actor_role = 'administrator'
  AND action IN ('scan_mode_changed', 'proof_requirement_changed');
ROLLBACK;"

# A later migration can still replace the function body as non-superuser
# postgres without re-granting CREATE (ownership persists; postgres is a member
# of the owner role).
check "after the revoke, non-superuser postgres can still CREATE OR REPLACE the audit function" "
BEGIN;
CREATE OR REPLACE FUNCTION public.audit_item_scan_mode_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS \$f\$ BEGIN RETURN NULL; END \$f\$;
SELECT pg_get_userbyid(proowner) = 'master_data_audit_writer' FROM pg_proc WHERE proname = 'audit_item_scan_mode_change';
ROLLBACK;"

# Informational: a new ALTER ... OWNER TO this role would need the grant again.
reassign="$(as_pg -d wims_hosted_fixed -c "BEGIN;
CREATE FUNCTION public.probe_0086() RETURNS int LANGUAGE sql AS 'SELECT 1';
ALTER FUNCTION public.probe_0086() OWNER TO master_data_audit_writer;
ROLLBACK;" 2>&1 || true)"
reassign="$(echo "$reassign" | grep -m1 ERROR || echo "no error")"
echo "info: a new OWNER TO master_data_audit_writer without re-granting CREATE -> $reassign"

# Re-run (coordinator request 2026-12-11, same as 0078-0082 and 0087-0093):
# 0086 re-applies as non-superuser postgres, and item 4's ownership, CREATE
# revoke and audit behaviour hold afterwards.
if out="$(as_pg -d wims_hosted_fixed -f "$MIGRATIONS/$TARGET" 2>&1)"; then
  pass "0086 re-applies as non-superuser postgres"
else
  echo "$out"
  fail "0086 does not re-apply as non-superuser postgres"
fi
check "after re-apply: audit functions still SECURITY DEFINER owned by master_data_audit_writer, CREATE revoked, one trigger each" \
  "SELECT (SELECT count(*) FROM pg_proc WHERE proname IN ('audit_item_scan_mode_change', 'audit_party_proof_requirement_change')
             AND prosecdef AND pg_get_userbyid(proowner) = 'master_data_audit_writer') = 2
      AND NOT has_schema_privilege('master_data_audit_writer', 'public', 'CREATE')
      AND (SELECT count(*) FROM pg_trigger WHERE tgname IN ('items_scan_mode_audit', 'parties_proof_requirement_audit',
             'pick_list_items_proof_level_immutable', 'receiving_lot_groups_scan_mode_immutable')) = 4"

if [[ "$FAIL" -eq 0 ]]; then echo "RESULT: all checks passed"; else echo "RESULT: failures above"; fi
exit "$FAIL"
