# Proposed Spec 15 Amendment — Sanitized Health Diagnostics Tasks

Status: Draft — implementation not approved  
Updated: 2026-12-18

## Sign-off status

- Product/Operations: user confirmed Administrator-only access, app-owned
  sanitized health summaries, 30-day retention, and the listed exclusions on
  2026-12-18.
- Spec 01 schema owner: Pending review of `system_health_snapshots` ownership.
- Spec 02 RBAC owner: Pending review of `diagnostics.read` and RLS.
- Spec 04 infrastructure owner: Pending review of health checks, collection,
  writer identity, schedule, and 30-day purge.
- Technical/database lead: Pending review of implementation feasibility.

The user decision approves the product policy only. This file remains Draft;
no schema or application implementation is authorized until all feature docs
and required owner/technical sign-offs are Approved.

## 1. Contract review

- [x] Record the approved policy choices and explicit exclusions.
- [ ] Spec 04: name each initial check and verify its output is app-owned,
  shallow, and free of user/party/request content.
- [ ] Spec 04: confirm the collector cadence, environment isolation, least-
  privilege writer identity, failure behavior, and monitoring.
- [ ] Spec 01: approve table ownership, naming, schema inventory entry, and
  migration sequencing.
- [ ] Spec 02: add `diagnostics.read` to the grant catalog and Administrator
  role grants; review the authenticated RLS predicate with
  `rbac-rls-reviewer`.
- [ ] Spec 04: approve 30-day TTL enforcement and a monitored scheduled purge.
- [ ] Confirm `/api/health` remains shallow/public and does not write snapshots
  as a side effect of user traffic.
- [ ] Record source-owner decisions in the Spec 00 revision log only after the
  related ownership files are approved.

## 2. Data model and write path (after approval)

- [ ] Add `system_health_snapshots` with the fixed enums and bounded nullable
  latency defined in `design.md`; no free-form error or identity fields.
- [ ] Add a server-only collector that can write only approved snapshot fields
  and is rate-limited per service/environment.
- [ ] Add the environment-scoped schedule and a purge for rows older than
  30 days. Verify retries are idempotent and purge failures alert operations.
- [ ] Prove direct authenticated user writes are denied; prove only the
  approved collector can insert.

## 3. Assistant adapter (after approval)

- [ ] Add typed, read-only `get_system_health` with no client-provided filters.
- [ ] Require current global `diagnostics.read` and recheck it before a
  user-bound RLS query; do not use service-role reads.
- [ ] Return only the latest fixed-enum snapshots, at most two service rows,
  with an as-of time and stale/unavailable status.
- [ ] Add safe unable-to-verify behavior for absent, stale, or unknown checks.
- [ ] Link only to an approved protected runbook destination; do not link raw
  provider consoles or logs.
- [ ] Add no-mutation and prompt-injection checks for the health tool.

## 4. Verification and release gates

- [ ] Vitest: fixed-field projection, enum allowlist, redaction, row bounds,
  staleness, empty state, and source-link contract.
- [ ] Real Postgres: Administrator select, non-Administrator denial, revoked
  grant denial, RLS session binding, collector-only insert, and 30-day purge.
- [ ] Route/server tests: unauthorized callers invoke no health query; provider
  receives no excluded data; no service-role read path exists.
- [ ] Playwright: current, stale, missing, and degraded health response;
  citations; unavailable guidance; keyboard/mobile assistant access.
- [ ] Spec 02/04/01 owner review and Technical Lead approval before changing
  this proposal's status to Approved or writing implementation code.
