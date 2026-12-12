# Implementation Plan — Receiving, Pallets, Locations, Inspection, and Carton Traceability

Status: **Approved plan (Product Owner, 2026-12-10). Not a spec.** It sequences work already approved in amendments. It does not change any approved requirement.
Date: 2026-12-10
Source amendments (all approved 2026-12-10 unless noted):
- `00-steering/receiving-lot-groups-and-location-customisation-amendment.md`
- `23-carton-level-traceability/amendment-pallet-label-format.md`
- `23-carton-level-traceability/amendment-scan-per-pallet.md`
- `23-carton-level-traceability/amendment-label-printing-placement.md`
- `23-carton-level-traceability/amendment-one-pallet-per-position.md`
- `23-carton-level-traceability/amendment-inspection-sampling-and-holds.md`
- `07-incoming-receiving/amendment-receiving-line-loop.md`
- Withdrawn: `23-carton-level-traceability/amendment-gs1-logistics-units.md` (not built)

## 1. Gate: what must happen before any code

`CLAUDE.md` allows code only when the owning `tasks.md` is `Approved` with both sign-offs. Approved amendments do not by themselves unlock code in `07`, `08`, `11`, `18`, `23`, or `25`. So the first step is documentation:

1. **Reconcile** the approved amendments into each owning spec's `requirements.md`, `design.md`, and `tasks.md`. This is a docs change, done by `spec-writer`. It must not contradict an approved requirement without a recorded decision.
2. **Add tasks** to each owning `tasks.md` as blocked items until their phase is reached.
3. **Get both sign-offs** on each reconciled `tasks.md` (or record that the approved amendment already covers it, per the repo's convention).

Until steps 1–3 are done, only the phases marked "docs" below may run.

## 2. Known conflicts to clear first

| # | Conflict | Action |
|---|---|---|
| C1 | `0077` migration number: `0077_receiving_lot_groups.sql` already exists on `v1`. The lot-group amendment's `0077` and `0078` plans clash with it. | Check that the existing `0077` matches the lot-group plan. If yes, keep it and start the next migration at `0078`. If no, renumber the new work. |
| C2 | Code for receiving lot groups (WP1–WP8) was approved 2026-12-10 under the per-WRR-line inspection grain, which was later changed to per lot group. | Check WP1–WP8 code for inspection grouping. Change it before merge. |
| C3 | `07` `tasks.md` line 43 says putaway happens after commit. The approved design says placement and commit are one command. | Correct the stale line in the reconciliation. |
| C4 | `18` §2.2 (one unique label per carton) is replaced for general goods by pallet labels. | Reconcile into `18`, keeping per-carton labels only for `carton` scan-mode items. |
| C5 | `07` R3.1–R3.7 and R2a(6) require per-carton scans. Replaced by pallet scans for `pallet` mode items. | Reconcile into `07`, keeping per-carton scans for `carton` mode and exceptions. |
| C6 | `23` R1 (a physical label per carton) is replaced by identity derived from pallet and position, with physical labels at breakout. | Reconcile into `23`. |
| C7 | WP9–WP11 (screen fixes) need task items and both sign-offs first. | Add task items; do not build until signed off. |
| C8 | VMI cron (WP13) is blocked on Edge Function secrets. | Keep blocked. Not part of this plan. |

## 3. Phases

Each phase: RED (failing test first) → GREEN → VERIFY, per `testing.md`. Database phases are verified on real Postgres, not mocks.

### Phase 0 — Docs (no code)
- Reconcile amendments into `01`, `07`, `08`, `11`, `18`, `23`, `25` (`spec-writer`).
- Resolve conflicts C1–C7.
- Add blocked tasks to each `tasks.md`.
- Sign-off on reconciled `tasks.md` files.

### Phase 1 — Data model
- Migrations (numbering from C1; names are proposals):
  - `0078_location_free_label_and_pick_sequence.sql`: free-text labels, case-insensitive uniqueness, `pick_sequence` (lot-group draft §3.2).
  - `0079_pallets.sql`: `pallets` table with Pallet ID, item, lot, count, status, parent link, external reference, and the position link `location_id` (pallet label draft R-PL-1 to R-PL-6).
  - `0080_one_pallet_per_position.sql`: partial unique index, one active pallet per storage position (one-pallet draft R-PP-1). Numbers of this and `0079` were swapped 2026-12-10 because the index needs the table.
  - `0081_carton_identity_and_states.sql`: derived carton identity, `reserved` state, breakout event (`23` amendment, `08` R3).
  - `0082_inspection_cases_per_lot_group.sql`: case per lot group (inspection draft R-IN-1, R-IN-2).
- RLS on every new table, mirroring the existing receiving policies.
- Owner: `database-builder`. Verify: `db-migration-verifier` on real Postgres.
- Review: `rbac-rls-reviewer`.

### Phase 2 — Receiving line loop (backend)
- Lot groups per line, blind count, pallet scan, duplicate and over-quantity rejection (`amendment-scan-per-pallet.md` R-SP-1 to R-SP-3, R-SP-10).
- Unwrap and child-pallet split with count check (R-PL-7, R-SP-11).
- Line commit as one idempotent placement-confirmation command (R-RL-5, R-RL-6; `07` R2a(4), R2a(8)).
- Lines that can't be placed stay open (R-RL-10).
- Owner: `backend-builder`. Review: `offline-sync-reviewer` (commit must stay Tier 2, online-only).

### Phase 3 — Putaway and positions
- Position scan, pallet scan, place into empty position (R-PP-2, R-PP-3, R-SP-5).
- Child pallets each to their own position (R-PP-5).
- Capacity as one pallet's CBM (R-PP-7).
- Owner: `backend-builder`.

### Phase 4 — Labels and printing
- Pallet IDs generated at commit; reprint keeps the same ID and is watermarked and logged (R-LP-2).
- Print at the event only (R-LP-1); print failure does not roll back the commit (R-LP-5).
- Loose-carton labels before moves (R-LP-7, R-LP-8).
- Whole-pallet hold prints nothing new (R-LP-9).
- Owner: `backend-builder` (ID generation and audit); `frontend-builder` (print actions).

### Phase 5 — Breakout, moves, picking, and dispatch
- Breakout as an event, with carton label (`23` amendment, `08` R3).
- Two-scan loose-carton move: carton, then destination (R-PL-9, R-SP-12).
- Pick by position; whole-pallet pick scans the pallet (R-PP-4).
- Dispatch keeps one scan per line (`08` R12, unchanged).
- Owner: `backend-builder`. Review: `integration-reviewer` (`07` → `08` seam).

### Phase 6 — Inspection
- Inspection destination opens one case per lot group (I1, R-IN-1).
- Sampling from storage: breakout, label, move one carton to an Inspection position; pallet stays (I2, R-IN-3 to R-IN-5).
- Whole-pallet hold for pallet-wide problems (I3, R-IN-6).
- Pass, fail, hold outcomes; quarantined stock not picked (R-IN-7, R-IN-9).
- Owner: `backend-builder`. Review: `integration-reviewer` (`07` → `11`).

### Phase 7 — Screens
- Receive screen: per-line loop, lot group cards, pallet scan, blind count, "Confirm placement" (`amendment-receiving-line-loop.md`, `05` route table).
- Putaway step on the same route, with step indicator.
- Reprint on `/receiving` WRRs tab; pallet and carton detail on `/inventory`.
- Owner: `frontend-builder`. Then `design-system-auditor` (`ui-ux-design-plan.md` §3, floor rules).
- Test: Playwright with scanner simulation (`testing.md`).

### Phase 8 — Map and counts
- Location Map cells show one pallet or empty (`25`, R-PP-8).
- Counts by position (R-PP-6, `26` R-SP-8).
- Owner: `frontend-builder` and `backend-builder`.

### Phase 9 — Data migration and UAT
- Backfill existing units and lots without changing inventory totals (`23` tasks, done item).
- Migration dry run on a copy of production.
- UAT with real WRR data (`20`).
- Owner: `documentation-writer` for training material; Product Owner sign-off.

## 4. Open questions that block specific phases

| Question | Blocks |
|---|---|
| VMI item code field: `supplier_item_code` or `customer_item_code` (pallet label draft §7 Q1) | Phase 4 label content for VMI |
| Pallet scan at putaway (one-pallet draft §6 Q1, recommended: keep) | Phase 3 |
| Loose cartons in a position (one-pallet draft §6 Q2) | Phase 3, Phase 5 |
| Which items are `carton` scan mode (scan-per-pallet R-SP-9) | Phase 2 |
| Commit grain: whole line or per pallet (line-loop §5 Q1) | Phase 2 |
| Blocked lines: pending putaway list or supervisor destination change (line-loop §5 Q2) | Phase 2, Phase 3 |
| Stored-stock inspection case grain (inspection §4 Q4) | Phase 6 |
| Sampling rule and hold reasons (inspection §4 Q1, Q2) | Phase 6 |
| Pallet reprint route, breakout screen, split screen (label placement §6) | Phase 7 |
| Capability keys for splits, breakout, migration printing (label placement §6 Q4) | Phase 4, Phase 5 |

## 5. Agent sequence per phase

Per `CLAUDE.md`: `spec-writer` → `test-writer` (RED) → builder → verifier or reviewer → `build-doctor`.

## 6. Definition of done

A phase is done when: its tests pass, its real-Postgres checks pass (for database work), the relevant reviewer has signed off, the owning `tasks.md` items are checked with evidence, and `build-doctor` reports a clean build.

## 7. Day-one scope for Saturday turnover (approved 2026-12-10, Product Owner in conversation)

In scope:
1. Receiving line loop: per line, lot groups, pallet scan, unwrap if needed, placement, one commit per line.
2. Pallet labels and reprints.
3. One pallet per position, enforced by the database, with putaway checks.
4. Pick by position for whole pallets.

**Revised 2026-12-10 (Product Owner): full scope required for Saturday turnover.** All phases are in scope, including partial-pallet breakout and loose-carton moves, inspection sampling, the Location Map, `carton` scan mode, all label types (L3–L6), and the data backfill. The earlier day-one cut is withdrawn.

Code status: no code has been changed for this plan yet. Both sign-offs are now recorded (Product Owner: User; second sign-off: andjhelyn, relayed in chat, 2026-12-10), so code may start under `CLAUDE.md`, one phase at a time, each with RED → GREEN → VERIFY evidence.
