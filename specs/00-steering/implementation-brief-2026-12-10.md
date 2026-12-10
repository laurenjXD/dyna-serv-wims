# Implementation Brief — Approved Fixes and Changes (2026-12-10)

**Purpose:** hand-off for an implementation session. Everything here is approved or explicitly open, and each item points to its source.
**Branch:** `v1`. Open PR #5 (`laurenjXD/dyna-serv-wims#5`) holds the docs and token changes already done.
**Read first:** `CLAUDE.md`, `specs/00-steering/system-audit-and-implementation-plan-2026-12-10.md`, `specs/00-steering/receiving-lot-groups-and-location-customisation-amendment.md`, `specs/00-steering/per-page-status-2026-12-10.md`, `specs/00-steering/design-system-audit-remediation-plan.md`.

---

## 1. Rules for this session (non-negotiable)

1. **Approval gate.** Application code may be written only for an item whose owning `tasks.md` is `Status: Approved` with both sign-offs. Items below marked **Approved** meet that bar (see each file's amendment block). Items marked **Open** do not.
2. **TDD per slice.** RED (failing test) → GREEN (minimal code) → VERIFY (real-Postgres for SQL/RLS, Playwright for flows). Write the test first; record the failing output.
3. **One slice per commit**, pushed to `v1`. Do not force-push. Do not rebase shared history.
4. **Do not write the lot number into new WRR forms.** Lot numbers belong to receiving lot groups (R-LG-1, R-LG-2).
5. **Do not claim a screen is fixed** until it has been checked in a browser at 375px and 1280px with a seeded role. Source scans are not verification.
6. **Floor screens:** no `backdrop-blur`, no text under 16px, primary actions ≥ 64px, other controls ≥ 56px, no success state before server confirmation.
7. **Skeletons, not spinners,** for any content loading. Keep a visually hidden status message and `aria-busy`. Sync status is a label, not a loading state (decision D3).
8. **Colour and font tokens** are decided (D1, D2). Use the Tailwind tokens; do not add raw hex in components. Brand blue `#0A2FAE`, navy `#071A63`, red `#D40007`, ink `#33414F`, slate `#5A6787`, canvas `#F3F6FE`. Fonts: Inter (UI), JetBrains Mono (codes only).
9. **Commit attribution:** follow the attribution reminder in the session that runs this brief. Do not put model identifiers in code comments or PR bodies.

---

## 2. Work packages

### WP0 — Test baseline (do first)
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:integration`, and the Playwright specs (`e2e/*.spec.ts`) with `--trace off`.
- Record pass/fail counts and the commit hash in `system-audit-and-implementation-plan-2026-12-10.md` §5 P4.
- **Exit:** a known baseline. Fix nothing else until the baseline is recorded.

### WP1 — Lot groups: schema (Amendment Phase 1) — **Approved**
- Migration `supabase/migrations/0077_receiving_lot_groups.sql`. Check the highest existing number first and use the next free sequential number if `0077` is taken. Do not rename existing files (D5).
- Create `receiving_lot_groups` as specified in the amendment §3.1 (`wrr_item_id`, `lot_number` non-empty, `carton_count > 0`, `quantity > 0`, `destination in (storage, inspection, missing)`, unique `(wrr_item_id, lot_number, destination)`), with RLS mirroring `wrr_items`.
- Backfill one group per existing `wrr_items` row. Map `disposition` to destination.
- Make `wrr_items.lot_number` nullable. Do not drop it.
- **Tests:** duplicate group rejected (real Postgres); backfill yields one group per legacy line; RLS denies cross-party read.
- **Sources:** amendment §3.1, R-LG-5, R-LG-6, R-LG-8.

### WP2 — Group validation (Phase 2) — **Approved**
- Update `lib/receiving/commit-validation.ts`.
- Rules: lot number trimmed, non-empty, ≤ 100 characters (R-LG-6); each committed group has exactly one lot number (R-LG-2); group quantities sum to the line's received quantity, with shortage/overage reported (R-LG-7).
- **Tests:** unit cases for each rule; shortage and overage shown before commit.

### WP3 — Commit one lot segment per group (Phase 3) — **Approved**
- Update the commit transaction in `lib/actions/receiving.ts`.
- One `lots` row per committed group, copying `lot_number`. Storage → available; Inspection → quarantined, one inspection case per **WRR line** (decision recorded 2026-12-10); Missing → no inventory.
- Keep the commit idempotent per line.
- **Tests:** one line, three groups → three lot segments with correct destinations and totals; Missing writes no ledger row; real Postgres.

### WP4 — WRR without lot number (Phase 4) — **Approved**
- Remove the required `lotNumber` check in `lib/receiving/wrr-schema.ts` (around lines 160–162 and 238).
- `lib/db/schema/wrr.ts`: `lotNumber` nullable.
- WRR create/edit UI: remove the lot field; show "Lot assigned at receiving" as read-only text.
- **Tests:** a WRR line saves with no lot number; a legacy line with a lot number still reads.
- **Per-page scan:** lot references per route are in `per-page-status-2026-12-10.md` (column "Lot field").

### WP5 — Location: free label and capacity (Phase 5) — **Approved**
- Migration `0078_location_free_label_and_pick_sequence.sql`: relax the zone check. `storage` rows need a non-empty label and positive `max_cbm_capacity`; `rcv`/`hold` rows keep null label and null capacity.
- Case-insensitive unique index on `lower(label)`.
- Optional `length_cm`, `width_cm`, `height_cm` (reference only; never used in allocation — decision recorded 2026-12-10).
- `lib/actions/locations.ts`: remove `generateLocationLabel` (~lines 105, 230). `lib/enrollment/location-schema.ts`: replace `maxPositionForRack` and the format builder with label and capacity validation.
- Editing capacity below current occupied CBM is rejected with a clear message (R-LG-12).
- **Tests:** free label accepted; duplicate (any case) rejected; capacity below occupancy rejected.

### WP6 — Pick order (Phase 6) — **Approved**
- Add `pick_sequence` backfilled from the current label ordering (numeric-aware, rack → level → position) so current allocation order does not change.
- `lib/withdrawal/allocation.ts`: replace label ordering (~lines 116–121, 241, 295) with `pick_sequence`, then label, then location ID (R-LG-15).
- **Tests:** FIFO regression suite; `pick_sequence` ordering; backfill keeps current order.

### WP7 — Bulk location generator (Phase 7) — **Approved**
- Naming template with preview table before commit; per-row errors for duplicates and invalid rows (R-LG-13).
- **Tests:** template preview; per-row errors.

### WP8 — UI: receiving lot groups, WRR, locations, documents (Phases 8–10) — **Approved**
- **Receiving page** (`app/(authenticated)/receiving/[wrrId]/receive/page.tsx`): per line, a lot-group editor — add group, lot number, carton count, destination. Show received total against expected, with an explicit shortage or overage line. Floor rules apply (WP10).
- **Scan flow:** scanning a carton selects its line; the operator assigns it to an existing lot group or starts a new one.
- **Locations** (`06`): label and capacity editable; rack/level/position become optional filter tags; bulk generator shows preview.
- **Portal** (`22`): supplier lot kept as "Supplier lot (reference only)"; never copied to `lots.lot_number` (R-LG-9).
- **Documents:** WRR and Delivery Receipt print lot numbers from lot groups, not `wrr_items.lot_number`.
- **Tests:** Playwright — multi-group line, shortage display, simulated scanner; snapshot test for documents.

### WP9 — Shared UI foundations (design remediation §3 step 1) — **Not yet approved for code.** Decisions D1–D3 are approved; the remediation plan is still a draft. Add task items to the owning specs (05, 03) and get both sign-offs first.
- `components/ui/Skeleton.tsx`: replace `bg-white/10` floor variant with a visible token colour; `motion-safe` pulse only.
- `components/ui/LoadingSpinner.tsx` and `components/ui/Button.tsx`: migrate `isLoading` to skeleton or pending text; remove the spinner once callers are migrated (4 files import it).
- `app/(authenticated)/loading.tsx`: replace the spinner with an authenticated-shell skeleton and a long-wait recovery state.
- `components/ui/Modal.tsx`: focus entry, focus containment, focus restoration, accessible name, close target ≥ 44px (office) / 56px (floor). **Use Radix Dialog (U1)** for the focus behaviour; keep our styling.
- `components/ui/TablePagination.tsx`: controls ≥ 44px office, ≥ 56px floor.
- Text-secondary contrast: `#5A6787` on white measures about 5.6:1, which passes 4.5:1 for normal text. Confirm on tinted surfaces.
- **Tests:** Vitest for skeleton `aria-busy` and status text; Playwright for modal focus trap and restore.

### WP10 — Floor screens (remediation §1.1) — **Not yet approved for code.** Add task items to each owning spec and get both sign-offs first.
- `components/global/ShellNavigation.tsx`: mobile labels 11px → 16px; keep 56px targets; check at 375px and 430px.
- Receiving sticky action and `CiPlImportModal`: remove `backdrop-blur` (receive page line ~725; `app/(authenticated)/receiving/_components/CiPlImportModal.tsx` lines 192, 301).
- `components/floor/ScanDiscrepancyModal.tsx`: remove blur; actions 44px → 56px.
- Dispatch primary action: 56px → 64px; checklist text ≥ 16px; quantity controls ≥ 56px (`app/(authenticated)/pick-lists/[pickListId]/dispatch/`).
- Warehouse-staff routes (`/inventory`, `/receiving`, `/outgoing`, `/profile`): floor text, targets, layout.
- Use `per-page-status-2026-12-10.md` to order the work. Blur count: 55 matches; small-text: 1,589 matches (includes office text).

### WP11 — Office components, charts, dashboards — **Chart motion and colours: decisions approved, no spec task yet (add first).** Status colours: **Open**.
- **Chart motion (U3):** short reduced-motion-aware animation on office dashboards (300–500ms); none on floor screens. Set `isAnimationActive` from a `prefers-reduced-motion` check. Only `components/analytics/WaterfallChart.tsx` disables animation today, and only on a helper bar.
- **Chart colours (F2):** replace legacy literals in `components/analytics/*`, `components/dashboard/*`, `components/reporting/*`, `components/reports/*` with token values (use the D2 palette).
- **Dashboard UI (U2):** own components plus Recharts; no admin template.
- **Open — status colours:** `status-held` (`#EF4444`) and `status-neutral` (`#64748B`) are not yet decided. Do not change them until the Product Owner decides.

### WP12 — Spec and doc clean-up still open — **Approved** (docs)
- `specs/11-transfer-and-inspection/requirements.md` line 17: the glossary still reads "Stock View replaces Master Inventory". Reconcile with D4 (Master Inventory dashboard).
- `specs/03-offline-mode-and-client-storage/`: code still shows spinners for sync; update spec wording (done) and the code under WP9/WP10.
- `docs/superpowers/plans/*`: add superseded banners (historical files still read as instructions).
- ~50 source files still reference `specs/00-steering/brand-design-system.md`. Change to `ui-ux-design-plan.md` (comment-only edits).

### WP13 — VMI daily balance cron (D7) — **Approved in principle; BLOCKED**
- Re-create the `pg_cron` schedule that calls the Edge Function `vmi-daily-balance-trigger`, which posts to `app/api/internal/vmi-daily-balance`.
- **Blockers:** the owner must supply `VMI_DAILY_BALANCE_SHARED_SECRET` and `VMI_APP_BASE_URL` through the secret store, and confirm the target project. Do not write secret values into the repo or chat.
- Verify with one successful run and the job record. Do not run it against billing data without the owner's confirmation.

### WP14 — Verification — **Required before any slice is called done**
- Authenticated browser review by role (Administrator, Supervisor, Warehouse Staff, Organization User) at 375, 430, 768 and 1280px.
- Capture loading, loaded, empty, unavailable, error and offline states where they apply.
- Record results per route in `per-page-status-2026-12-10.md`.

---

## 3. Order of work

1. WP0 (baseline).
2. WP1 → WP2 → WP3 → WP4 → WP5 → WP6 → WP7 (lot groups and locations; schema first).
3. WP8 (UI for WP1–WP7).
4. WP9 (shared foundations), then WP10 (floor screens) and WP11 (office and charts).
5. WP12 (docs), WP13 (cron, when unblocked), WP14 (verification, throughout).

Dependencies: WP2–WP4 need WP1. WP8 needs WP1–WP7. WP10 needs WP9.

---

## 4. Recommended model per work package

Use the model IDs from the platform's model list.

| Work package | Recommended model | Why |
|---|---|---|
| WP0 baseline, WP12 doc clean-up | `claude-haiku-5-5` | Mechanical runs and text edits |
| WP1 migrations and RLS, WP3 commit transaction, WP5 migration, WP6 allocation order | `claude-opus-5-5` | Money-path and inventory-ledger correctness; RLS mistakes are costly |
| WP2, WP4, WP7 validation and generator logic | `claude-sonnet-5-5` | Clear rules; good test coverage per effort |
| WP8, WP9, WP10, WP11 UI and components | `claude-sonnet-5-5` | Component work against the design rules |
| WP14 verification and per-page review | `claude-sonnet-5-5` | Browser checks and written evidence |
| Review passes (RLS, offline, design) | `claude-opus-5-5` | Judgement-heavy review of the above |

If the session is limited to one model, use `claude-opus-5-5` for the whole lot-group work (WP1–WP8) and `claude-sonnet-5-5` for the screen fixes (WP9–WP11).

---

## 5. Definition of done (per slice)

- RED test recorded as failing, then GREEN, then VERIFY evidence (real Postgres or Playwright output).
- `npm run typecheck` and `npm run lint` pass; the slice's test suite passes.
- Screen slices: browser check at the required widths, with a note in `per-page-status-2026-12-10.md`.
- Owning `tasks.md` item checked off with the evidence link.
- Commit pushed to `v1`; PR #5 or its successor updated.

---

## 6. Open items the implementing session must not decide alone

1. Status-semantic colours (`status-held`, `status-neutral`) — Product Owner.
2. D7 VMI cron secrets and target — owner.
3. Any change to a Product Owner decision in this brief — stop and ask.

---

## 7. Approval scope recorded 2026-12-10

- **Approved for code:** WP1–WP8 (receiving lot groups, WRR without lot, location free label and capacity, pick order, bulk generator, and their UI and documents).
- **Not yet approved for code:** WP9–WP11 (screen fixes and charts). They need task items in their owning specs and both sign-offs first.
- **Blocked:** WP13 (VMI cron). The owner does not yet have the Edge Function secrets, so this stays open until they are provided.
- WP0 (test baseline) and WP12 (docs) may proceed at any time.
