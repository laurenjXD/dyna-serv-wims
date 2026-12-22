# System Audit and Implementation Plan — 2026-12-10

**Status:** Audit complete for the scope listed in §1. Plan is a proposal awaiting Product Owner decisions in §4. Documentation only; no application code was changed.
**Owner:** Product Owner (decisions), Track A/B leads (execution).
**Supersedes:** the stale-reference cleanup list in `stale-reference-audit.md` (2026-12-03) for the items closed here.

---

## 1. Audit scope and method

| Area | How it was checked | Limits |
|---|---|---|
| Spec folders `specs/00`–`26` | Read status lines, grepped for retired terms and dead paths, checked each referenced file exists | Feature contracts were not re-reviewed for business logic |
| Routes and API | Counted `page.tsx` and `route.ts` files | Role-gated rendering not browser-checked |
| Database (live) | Read-only catalog queries on project `vjfbmhdirzdiodjqlggu` (`supabase-pink-yacht`, ap-southeast-1), 2026-12-10 | Other replication rows not re-verified |
| Migrations | Listed `supabase/migrations/` (86 `.sql` files) | Not replayed against a scratch database |
| Tests | Counted test files | **Not run** in this pass |
| Browser / visual | Not done | Needs seeded role accounts |

---

## 2. How the system works today

### 2.1 Stack (as implemented)

- **App:** Next.js App Router. 75 `page.tsx` routes; 12 `route.ts` handlers (`billing/vmi/...`, `brand/logo`, `dashboard/inventory-pdf`, `documents/[id]/download`, `enrollment/export`, `health`, `internal/vmi-daily-balance`, `migration/ubot`, `pick-lists/[id]/receipt`, `ping`, `portal/inventory/export`, `sync`); ~61 files with `"use server"`.
- **Business logic:** `lib/` domains — actions, analytics, approval, auth, barcode, billing, db, documents, enrollment, fifo, inventory, location-map, logistics, migration, notifications, offline, organizations, parsers, portal, rbac, receiving, security, shell, supabase, transfer, user-settings, withdrawal.
- **UI:** `components/` families — analytics, barcode, billing, dashboard, floor, global, inventory, items, migration, print, profile, reporting, reports, settings, shared, tables (TanStack `DataTable`), ui.
- **Data access:** Supabase Postgres with RLS, Drizzle ORM (`drizzle-orm`, `postgres`), Supabase SSR auth.
- **Other packages in use:** `@sentry/nextjs`, `@upstash/ratelimit` / `redis`, `resend`, `pdf-lib`, `pdf-parse`, `exceljs`, `xlsx`, `html5-qrcode`, `recharts`, `sharp`.
- **Hosting:** `app/layout.tsx` sets `preferredRegion = "hnd1"` (Tokyo). See D6.
- **Scripts:** `dev`, `build`, `lint`, `typecheck`, `test` (vitest), `test:integration`, `db:generate`, `db:migrate`.

### 2.2 Database (live, verified 2026-12-10)

| Item | Live value | Repo or prior doc said |
|---|---|---|
| Public tables | **121** | 62 (inventory 2026-12-07) |
| RLS enabled | 121 of 121 | "all 62" |
| RLS forced | 14 | 49 |
| Public policies | 120 | 141 |
| Storage policies (`storage.objects`) | 0 | 16 |
| Public functions | 314 | 16 |
| Indexes (public) | 438 | 135 |
| Stored objects | 0 | 0 (matches) |
| `cron` schema / `cron.job` | **absent** | Migrations 0032 and 0036 schedule jobs (see §3, finding F3) |
| Migrations in repo | 86 `.sql` files | 86 (matches) |

### 2.3 Migrations

- Numbered `0001`–`0086`, with **four malformed prefixes** that collide with real numbers: `003201_`, `003301_`, `003401_`, `003501_` alongside `0032`–`0035`.
- Cron-related migrations: `0032_commitment_expiry_cron_sweep`, `0036_vmi_daily_balance_cron_schedule`, and `0076_material_expiry_policy` also mentions cron.
- Local migration history cannot yet be treated as the record of what the live database has applied (see §3, F4).

### 2.4 Background work and external triggers

- VMI daily balance: `pg_cron` (migration 0036) → `pg_net` HTTP POST → Supabase Edge Function `vmi-daily-balance-trigger` → `app/api/internal/vmi-daily-balance`. **In the live database the `cron` schema does not exist**, so this chain is not running.
- Commitment expiry sweep (migration 0032): no route or job located by search in `app/` or `lib/`. Not verified further.
- Edge function secrets required: `VMI_DAILY_BALANCE_SHARED_SECRET`, `VMI_APP_BASE_URL`. Values not checked.

### 2.5 Specs and delivery tracking

- 25 feature folders present (`01`–`18`, `20`–`26`). **`19-dispatch-scheduling-and-delivery-tracking` is intentionally absent** (reserved and deferred per `CLAUDE.md`).
- Every feature `tasks.md` carries `Status: Approved`. Approval means the spec is authorized for build, not that it is built.
- `gantt-mapping.md` is the live delivery status source.
- Several Approved specs still carry older visual or terminology decisions (see §3, F1–F2).

### 2.6 Tests

- 230 test files (`*.test.ts(x)`), 3 Playwright e2e specs (`auth-and-pages`, `dynamic-rbac`, `floor-ui`).
- **Not executed in this audit.** Pass/fail status is unknown and must be established before any "done" claim.

---

## 3. Findings

Severity: **H** blocks a launch or risks data/operations; **M** wrong guidance that will cause rework; **L** cosmetic or housekeeping.

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| F1 | H | **Visual source of truth is unresolved.** Steering plan says Vibrant Blue `#2563EB` and DM Sans/Glacial; Tailwind uses `#0A2FAE` and Etna/DM/Avenir; `app/layout.tsx` loads Inter + JetBrains Mono via fontsource; revision log 2026-08-09 records Inter + JetBrains Mono as approved. | `tailwind.config.ts`, `app/layout.tsx`, `ui-ux-design-plan.md` §2 |
| F2 | M | **Retired fonts/palette remain in code and specs.** 21 active source files still use Epilogue, Outfit, Roboto Mono or the old `#002060` / `#2E4094` / `#9A3412` / `#1E293B` values. Spec 05 says Epilogue/Inter/JetBrains are "absent" while the 2026-08-09 decision approved Inter/JetBrains. | `stale-reference-audit.md` §P1; `specs/05-*/requirements.md:156` |
| F3 | H | **Scheduled VMI balance job is not running.** Live DB has no `cron` schema; migration 0036 depends on it. | Live catalog query 2026-12-10 |
| F4 | H | **Migration history cannot be trusted as the live record.** The 2026-12-07 inventory reports one row in each history table, with no numeric versions; not re-verified on 2026-12-10. Malformed prefixes (F5). | `replication-inventory-2026-12-07.md` |
| F5 | M | **Malformed migration prefixes** (`003201_` … `003501_`). Renaming an applied migration can break history; leave names until reconciled. | `ls supabase/migrations` |
| F6 | H | **Region mismatch.** App functions pinned to `hnd1` (Tokyo); live DB is `ap-southeast-1` (Singapore). The 2026-08-17 revision log entry assumed Tokyo. Each authenticated request pays a cross-region round trip. | `app/layout.tsx:17`; `list_projects` |
| F7 | M | **Replication inventory was wrong** on 7 counts (tables, RLS, policies, functions, indexes, storage policies) and linked a missing snapshot file. | Corrected in this pass |
| F8 | H | **Loading UI uses spinners** despite the skeleton-only direction. 16 files use `animate-spin`; `app/(authenticated)/loading.tsx` renders a spinner and "Loading your workspace…". | Source grep |
| F9 | H | **Floor surfaces still use backdrop blur**: 61 `backdrop-blur` occurrences, including the receiving sticky action region (`receiving/[wrrId]/receive/page.tsx:725`) and the CI/PL import modal. | Source grep |
| F10 | M | **Modal has no focus management**: `components/ui/Modal.tsx` sets `role="dialog"` and handles Escape + scroll lock only. | `Modal.tsx:35–70` |
| F11 | M | **Floor text below 16px** widespread (293 `text-[11|12|14px]` matches; not all on floor screens, needs per-screen review). `TablePagination` uses 32px controls. | Source grep |
| F12 | M | **Broken design-guide link** to `specs/00-steering/brand-design-system.md`, which does not exist. Spec references corrected in this pass; ~50 source files still reference it. | `link check` |
| F13 | M | **Terminology drift** in specs: "Daily Inspection" as UI label (spec 11), "SKU" in item descriptions, "Internal Warehouse" as UI label. Corrected in the listed specs this pass. | `grep` |
| F14 | M | **Surface naming conflict for Daily Inspection.** Spec 11 `requirements.md` says Stock View (`/inventory`); spec 11 `design.md`/`tasks.md` say Master Inventory dashboard; the 2026-08-06 amendment says Master Inventory. | Spec 11 |
| F15 | M | **Spec 03 mandates a blue spinner** for sync state, which conflicts with the skeleton rule. | `specs/03-*/design.md` |
| F16 | L | **Superseded/archived docs still read as instructions** (`docs/superpowers/plans/*`, `design-system/.../MASTER.md`, `track-2-handoff.md`). MASTER.md now has a banner; the others need the same treatment. | `docs/superpowers/plans/` |
| F17 | L | **Agent guidance** (`.claude/agents/design-system-auditor.md`, `frontend-builder.md`, `project-scaffolder.md`) hard-coded retired fonts and palette. Corrected to role tokens this pass; exact values wait on D1/D2. | `.claude/agents/` |
| F18 | M | **Tests not run** in this audit, so the 230 test files have no current pass/fail record. | — |

### 3.1 What was corrected in this pass

- `CLAUDE.md` and `.claude/skills/implement-feature/SKILL.md`: pointers to superseded `implementation-kickoff.md` now point to `gantt-mapping.md`.
- Specs 01, 10, 11, 12, 16, 20, and `track-a-codex-implementation-plan.md`: dead `brand-design-system.md` and `specs/00-steering/CLAUDE.md` references fixed; retired font families and `#002060` replaced with role names; UI-facing "Daily Inspection", "SKU", and "internal warehouse" terms corrected.
- `specs/12-vmi-billing/tasks.md`: migration path corrected to the real filename.
- `design-system/dyna-serv-wims/MASTER.md`: superseded banner added.
- `.claude/agents/*`: retired hex and font values replaced with token references.
- `supabase/replication-inventory-2026-12-07.md`: counts corrected to live values where verified; missing-snapshot dependency documented.

### 3.2 Left intentionally (historical records)

`specs/00-steering/revision-log.md`, `stale-reference-audit.md`, the 2026-12-03 audit reports, and `docs/superpowers/plans/*` keep their old values because they are dated records. They are labelled, not rewritten.

### 3.3 Known dead references still open

Planned-but-unbuilt files (unchecked in `tasks.md`) are left as-is: `app/api/export/*` (spec 16), `supabase/seed_uat.sql` and `uat_signoff_template.md` (spec 20), `lib/ui/user-messages.ts` (steering guide). Dead references in `track-2-handoff.md` and `docs/superpowers/plans/*` are historical and are addressed under phase P2.

---

## 4. Decisions

Recorded 2026-12-10 from the Product Owner's answers. Status column shows what has been applied in the repository.

| ID | Decision | Status |
|---|---|---|
| D1 | Font roles: Inter for headings, body and labels; JetBrains Mono for codes and identifiers. Applied to steering docs, specs 05/08/12/22, and `tailwind.config.ts`. | Applied in docs and tokens |
| D2 | Colour tokens: company palette. Brand blue `#0A2FAE` (primary), navy `#071A63`, red `#D40007`, ink `#33414F`, slate `#5A6787`, pale canvas `#F3F6FE`. Legacy values mapped in specs. | Applied in docs and tokens. Status-semantic colours (`status-held` `#EF4444`, `status-neutral` `#64748B`) not changed yet |
| D3 | Loading: skeletons for content loading. Sync is a live status label, not a loading state (no spinner, no skeleton). | Applied to spec 03 wording. Code still has spinners (F8) |
| D4 | Daily Inspection starts from the Master Inventory dashboard (matches the Product Owner decision recorded in `CLAUDE.md`). | Spec 11 wording still to align (see note) |
| D5 | Leave applied migrations unchanged; document the malformed-prefix mapping; use sequential numbers for new migrations. | Documented in §5 P3 |
| D6 | Function region moved from Tokyo (`hnd1`) to Singapore (`sin1`) to match the live database (`ap-southeast-1`). | Applied in `app/layout.tsx` and `app/(authenticated)/inventory/export/route.ts`; deploy not yet verified |
| D7 | Re-create the VMI daily-balance `pg_cron` job in the live database. Approved in principle; **not executed**. Needs the Edge Function secret setup (`VMI_DAILY_BALANCE_SHARED_SECRET`, `VMI_APP_BASE_URL`) and a confirmed target. | Pending execution |
| U1 | Radix UI as the one new UI dependency, for dialogs and focus. | Approved; to install with the modal slice |
| U2 | Own components plus Recharts; no full admin template. | Approved |
| U3 | Charts: short reduced-motion-aware animation on office dashboards; no chart animation on floor screens. | Approved; to implement with dashboard slices |

**Note on D4:** spec 11 `requirements.md` line 17 still says "Stock View replaces Master Inventory", which conflicts with the Master Inventory decision. This needs a short follow-up edit.

## 5. Implementation plan

Each phase has an owner, a gate, and exit criteria. No phase authorizes application code unless a feature's `tasks.md` is already Approved with the required sign-offs and the task is listed there.

### Phase P0 — Documentation cleanup (done 2026-12-10, this pass)

- Dead-path and terminology corrections listed in §3.1.
- Exit: link check re-run shows only intentional references (historical records and planned files).

### Phase P1 — Decisions

- **Gate:** Product Owner answers D1–D7.
- **Work:** Record each answer in `revision-log.md` (dated) and update `ui-ux-design-plan.md` §2 and §8 with the chosen tokens.
- **Exit:** One visual source of truth; `design.md`, `ui-ux-design-plan.md`, `tailwind.config.ts`, and `layout.tsx` agree.

### Phase P2 — Spec and doc reconciliation (docs only, allowed now)

1. Spec `05`: reconcile requirements, design and tasks to D1/D2. Fix the contradicting completed task (font load marked `[x]` against the current import).
2. Spec `08` and `16`: replace DM Sans / Etna / Fira references per D1 (exact family names).
3. Spec `03`: replace the blue-spinner sync mandate per D3.
4. Spec `11`: apply D4 across requirements, design, tasks.
5. Spec `10`: replace the header `brand-navy` hex with the D2 token value.
6. Archive or banner superseded docs: `track-2-handoff.md` (already bannered), `docs/superpowers/plans/*` (add a superseded banner), `design-system/.../MASTER.md` (done).
7. Update the ~50 source files that still reference `brand-design-system.md` to `ui-ux-design-plan.md`. This is code comments only (source edits, not behaviour) and needs `frontend-builder` review under the approval rule. Pending approval.
8. Regenerate the schema snapshot from the live project and commit it, or delete the snapshot references.
9. Add a repo script or CI check that fails on dead `specs/` and `docs/` links (the scan used in this pass).
- **Exit:** Link check returns only intentional entries; no spec states a retired family or palette as current.

### Phase P3 — Migration and live-environment reconciliation

1. Produce a migration-to-live mapping from `supabase_migrations` (or the closest equivalent) against `supabase/migrations/`.
2. Decide D5 and document the malformed-prefix mapping.
3. Confirm the live region (F6) and decide D6. Change `preferredRegion` only with approval.
4. Decide D7. If approved, re-create the `pg_cron` schedule and the edge function secrets in the live project, then verify one successful run.
5. Re-verify the remaining replication rows (views, triggers, extensions, auth, buckets, realtime) and correct `replication-inventory-2026-12-07.md`.
- **Exit:** A written record of what is applied, what is not, and what is scheduled.

### Phase P4 — Test baseline

1. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:integration`, and the Playwright e2e specs with `--trace off`.
2. Record results (pass, fail, skipped) with commit hash in this document.
- **Exit:** A known baseline. Any "done" claim after this point cites it.

### Phase P5 — Implementation slices (needs approved tasks)

Order follows `design-system-audit-remediation-plan.md` §3, after D1–D3 are decided:

1. Shared foundations: tokens and fonts; `text-secondary` contrast; skeleton primitive; modal focus.
2. Floor-critical: `ShellNavigation` labels; receiving and putaway text and blur; dispatch sizing; scan-discrepancy dialog.
3. Shared office and portal: pagination targets; tables; loading states route by route.
4. Loading sweep: replace the 16 `animate-spin` sites and `LoadingSpinner` callers; keep truthful status text.

Each slice: test first (`test-writer`), build (`frontend-builder` / `backend-builder`), audit (`design-system-auditor`), verify, then record in the remediation plan §5.

- **Gate per slice:** the owning `tasks.md` item exists and the spec is Approved for it. If not, the spec-writer adds the task first.

### Phase P6 — Verification

- Authenticated visual review by role (Administrator, Supervisor, Warehouse Staff, Organization User) at 375, 430, 768 and 1280px, capturing loading, loaded, empty, unavailable, error and offline states.
- Screenshots and results recorded in the remediation plan.

---

## 6. Risks

- **Billing:** the VMI daily balance job is not running (F3). Any VMI period close relying on it needs a manual check before approval of D7.
- **Region latency:** F6 adds round trips on every authenticated page until fixed.
- **Migration history:** F4/F5 means a re-deploy could apply or skip migrations unexpectedly. No `db push` until P3.
- **Test baseline unknown:** F18. Do not report implementation as verified before P4.

---

## 7. Sign-off

| Role | Name | Date | Decision |
|---|---|---|---|
| Product Owner | | | D1–D7 |
| Track lead | | | P2 acceptance |
| Database owner | | | P3 acceptance |

---

## Baseline record (WP0, 2026-12-10, commit before this entry)

Run on the branch `v1` with dependencies installed from the lockfile (`npm ci`). Nothing was fixed in this step.

| Check | Result |
|---|---|
| `npm run typecheck` | **Pass** (exit 0) |
| `npm test` (vitest, unit) | **32 failed, 2,467 passed** in 221 files; 7 files fail: `lib/actions/__tests__/withdrawals.test.ts` (22), `lib/withdrawal/__tests__/allocation.test.ts` (4), `app/(authenticated)/pick-lists/[pickListId]/dispatch/__tests__/page.test.tsx` (2), `lib/db/schema/__tests__/pick_lists.test.ts` (1), `lib/db/schema/__tests__/enums.test.ts` (1), `lib/db/queries/__tests__/inventory.test.ts` (1), `app/(authenticated)/inventory/_components/__tests__/MultiItemPickListDraft.test.tsx` (1) |
| `npm run lint` | **1 error**, 157 warnings |
| `npm run test:integration` | Not run (needs a real Postgres) |
| Playwright e2e | Not run |

The dominant failure is `expiry_policy_unavailable` thrown from `lib/inventory/expiry-acknowledgement.ts` during `commitWithdrawal`. That points to the expiry-policy work (08 / material expiry amendment) not being wired into the test fixtures, not to the lot-group work. Investigate before WP6 (allocation order) changes allocation.

### Real-Postgres baseline (WP0, same date)

Run against a disposable local PostgreSQL 16 (not the live project), with `supabase/tests/local-stub.sql` applied first and a fresh database for the run.

| Check | Result |
|---|---|
| `npm run test:integration` (6 files) | **5 failed, 3 passed, 45 skipped** |
| Failing | `receiving.commit-line.integration.test.ts` (WP3 path); `rls-pool.drizzle.integration.test.ts`; `withdrawals.integration.test.ts` (4 cases: reservation, FIFO across two lots, expiry, sweep). Pick-list errors: `carton_traceability_incomplete` |

Treat these as pre-existing until each is traced. Fix them under their own slices, not inside WP1–WP8 changes.
