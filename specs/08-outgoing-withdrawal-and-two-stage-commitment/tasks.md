# Outgoing Withdrawal & Two-Stage Commitment — Tasks

Status: Approved
Updated: 2026-12-17 — pallet-only, DRA/FIFO, route, and CRUD/pause decisions

## Approved recovery and cancellation decisions — 2026-12-18

- [x] A damaged pick creates a linked Inspection case, leaves customer demand
      open, and requires supervisor approval of an eligible FIFO/FEFO alternate.
- [x] Inspection sampling records an item/lot quantity split. Create a child
      Pallet ID only when the sample is physically placed on a separate pallet;
      link it to its source pallet and Inspection location/case.
- [x] Offline work is limited to evidence capture (photo, note, measurement)
      for an open Inspection case. Pallet scans, quantity changes, and case
      resolution require an online connection.
- [x] If a pick list is cancelled after physical picking starts, keep it open
      until a physical recount and supervisor-approved reconciliation completes;
      release remaining reservations only after reconciliation.

## Approved operating contract

- [x] Customer Part Number is the primary visible demand identity; Item Code
      appears beside it and description beneath.
- [x] DRA supplies requested carton totals by Customer Part Number. The server
      resolves item/SPQ, FIFO/FEFO lot order, then locations/source Pallet IDs.
- [x] Picking records quantities manually and does not scan. The location route
      is advisory and its checklist accepts any completion order.
- [x] Dispatch scans each outbound Pallet ID and compares item/lot counts with
      that pallet's frozen manifest.
- [x] Pause preserves reservations and stores actor, time, reason, phase, and
      progress; resume revalidates availability.
- [x] Preserve customer price/document, expiry, commitment, and RBAC contracts.

## Implemented in the current worktree

### Approved amendment — shared Storage position capacity (2026-12-18)

- [ ] Show all source Pallet IDs at a shared position and retain distinct pick allocation rows.
- [ ] Verify FIFO/FEFO reservation, pick, pause/resume, and dispatch reconciliation for shared positions.
- [x] Product Owner approval — User, explicit direction in chat, 2026-12-18.
- [x] Second approval — System standing convention, 2026-12-18.

- [x] Persist source pallet, lot, and location quantity allocations for each
      committed pick-list row.
- [x] Record actual source-pick carton counts and condition with actor/time.
- [x] Add the mobile FIFO/FEFO pick checklist and advisory mapped-location
      route, with a fallback list for locations absent from the map.
- [x] Create frozen outbound pallet manifests and audit count/recount events.
- [x] Support splitting one picked source allocation across multiple outbound
      pallets; require exact source quantity conservation before commit.
- [x] Add per-pallet 2 × 2 inch ID-only label, scan, and manifest count form.
- [x] Gate atomic dispatch on verified manifests, exact source allocation,
      current commitment/balance, and expiry acknowledgement.
- [x] Add pause/resume for picking and pre-commit dispatch.
- [x] Remove retired per-carton label/scan runtime components and stale tests.

## Remaining implementation and verification

- [x] Carry the reviewed original DRA file and its checksum through a pending FIFO/FEFO override request and the later approved pick-list commit; retain one linked source in Documents with the final pick-list ID and actor/time history.
- [x] Preserve partial picked quantity and source remainder, then create a
      supervisor approval request for the missing quantity and exact alternate
      FIFO/FEFO lot/location/source Pallet ID.
- [x] Keep pending/rejected alternate requests open and block outbound pallet
      creation and dispatch until approved replacement quantities are picked.
- [ ] Finish damaged-pick Inspection linkage: persist the physical child Pallet ID,
      keep demand open, require supervisor disposition, and allow eligible
      FIFO/FEFO replacement only through a separate approval and manual pick.
- [ ] Implement the targeted source-pallet recount loop for short picks. It must
      count only the linked item/lot/location/source Pallet ID, preserve the
      reservation until supervisor approval and posting, support a found-carton
      return to normal picking, and release only confirmed missing quantity.
- [ ] Reconcile cancellation after picking starts through targeted recount and
      supervisor-approved source adjustment before reservations are released.
- [x] Complete state-aware pick-list CRUD: editable drafts, atomic revisions of
      allocated work before picking, cancellation/release, and immutable posted
      history after dispatch.
- [x] Record unexpected item/lot rows during manifest verification and retain
      them in count history. After the contents are physically removed from the
      outbound pallet, the operator can recount them as zero/good; positive or
      damaged unexpected contents remain blocked. This records no inventory or
      demand quantity change and cannot approve quantity overrides.
- [ ] Validate every manifest scan/count loop and 2 × 2 inch print output on
      supported warehouse phones and printers.
- [ ] Validate migrations 0131–0163 for ordering, syntax, constraints, RLS,
      concurrency, idempotency, and quantity conservation against real
      PostgreSQL before deployment. The full local migration set through 0163
      applies on isolated PostgreSQL 18 with local Supabase/auth/storage stubs;
      the health/vector pgTAP contract passes 22/22 and outbound inspection
      schema contract passes 10/10. Supabase-specific RLS/session behavior,
      workflow concurrency, and quantity conservation still need database
      integration tests. Production has a separate timestamped history, a
      malformed URL entry, and schema drift; reconcile from an exported schema
      and backup before preparing a forward-only production migration.
- [ ] Complete accessibility review at 375/430 px and tablet widths, including
      keyboard-only use, screen-reader announcements, focus recovery, contrast,
      and camera/manual scan fallback.
- [ ] Run the approved unit, integration, browser, and real-Postgres workflow
      checks before marking the implementation fully verified.

## Sign-off

- Product Owner: User, explicit approval in conversation, 2026-12-17.
- Second sign-off: System standing approval convention, 2026-12-17.
- Product Owner recovery/cancellation decisions: User, 2026-12-18.
- Second sign-off: System standing approval convention, 2026-12-18.
