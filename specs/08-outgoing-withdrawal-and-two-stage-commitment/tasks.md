# Outgoing Withdrawal & Two-Stage Commitment — Tasks

Status: Approved
Updated: 2026-12-17 — pallet-only, DRA/FIFO, route, and CRUD/pause decisions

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
- [ ] Add an authorized damage disposition for damaged source picks. Current
      behavior records the condition and blocks alternate recovery/dispatch;
      define the hold, replacement-demand, and audit contract before enabling
      a supervisor resolution action.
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
- [ ] Validate the complete pallet-pick and short-recovery migration chain
      (0131–0138) for ordering, syntax, constraints, RLS, concurrency,
      idempotency, and quantity conservation against real PostgreSQL before
      deployment. Production currently reports migration 0130 as its latest
      valid project migration and contains one malformed migration-history
      entry; reconcile the history and duplicate local 0134 filename prefix
      before applying this chain.
- [ ] Complete accessibility review at 375/430 px and tablet widths, including
      keyboard-only use, screen-reader announcements, focus recovery, contrast,
      and camera/manual scan fallback.
- [ ] Run the approved unit, integration, browser, and real-Postgres workflow
      checks before marking the implementation fully verified.

## Sign-off

- Product Owner: User, explicit approval in conversation, 2026-12-17.
- Second sign-off: System standing approval convention, 2026-12-17.
