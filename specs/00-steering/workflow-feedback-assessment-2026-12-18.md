# Receiving, Inventory, Pick, Dispatch, and Import Feedback Assessment

**Status:** Active implementation review  
**Scope:** Receiving/WRR, CIPL, Master Inventory pallet register/detail, pick-list CRUD and pause/resume, picking, dispatch, and DRA import.  
**Design source:** `design-system-proposal-2026-12-03.md` (approved for these surfaces 2026-12-18), `ui-ux-design-plan.md`, and `error-message-writing-guide.md`. The superseded `design-system/dyna-serv-wims/MASTER.md` is not a source of new UI.

## Apple HIG guidance reviewed

- [Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles): preserve operator agency, support recovery, and make the next action and hierarchy clear.
- [Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback): match urgency to the feedback form; keep status beside the affected record; use interruptive alerts only for consequential decisions.
- [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility): support multiple ways to perceive and operate the interface, visible labels, readable text, contrast, and non-color status cues.
- [Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts): reserve dialogs for decisions that need interruption; keep routine progress and recoverable errors in context.
- [Text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields): use clear labels and input affordances; preserve entered content when validation fails.

These are translated into accessible web patterns. They do not replace approved workflow contracts or imply Apple-platform conformance.

## Shared interaction rules

1. **Loading and refresh:** use content-shaped skeletons, `aria-busy`, and one concise live status. During refresh, keep safe confirmed content visible. Do not turn failed reads into empty states.
2. **Empty and no results:** explain whether there is no work or the search/filter has no match; offer the next useful action (create, clear filters, or broaden search).
3. **Validation:** associate error text with the visible field, preserve valid draft values, summarize multiple errors when needed, and move focus to the first invalid field after submit.
4. **Recoverable failure/conflict:** use an inline `role="alert"` beside the affected task with a retry, refresh, or edit action. Never expose raw exceptions or report a partial write as complete.
5. **Pending:** keep the control label/context, prevent duplicate submission, and announce the operation. Use only for the period the server request is pending.
6. **Confirmed success:** physical and inventory-changing actions use an in-context `role="status"` only after server confirmation. If a secondary document/label step fails, name the primary committed outcome and the separate retry action.
7. **Toast:** office-only and supplementary. Use one short toast for a confirmed non-physical action whose outcome is not otherwise visible. Never use a toast as the sole receipt for receiving, putaway, pick, reservation, pause, dispatch, or inventory mutation. Do not toast validation, offline blocks, or a failed read as success.
8. **Dialogs:** reserve for irreversible/costly choices such as cancellation after physical work or a supervisor decision. State consequences and available choices; routine save, scan, and navigation need no confirmation dialog.
9. **Tooltips:** office-only progressive disclosure for a term/control that benefits from explanation. The trigger remains keyboard operable, has a descriptive accessible name and 44px target, and the tooltip is supplemental; floor instructions stay visible in the flow.
10. **Breadcrumbs:** use shared breadcrumbs on office list/detail/edit/create routes with stable parents. Hide them in print. Floor scan/receive/pick/dispatch steps use a prominent direct back/recovery action and no breadcrumb.
11. **Floor behavior:** 16px minimum text, solid surfaces, 56px minimum touch controls (64px primary action), visible focus, touch/keyboard/scanner fallback, status label/icon/text (not color alone), and reduced-motion support.

## Route/state coverage contract

| Surface | Loading / refresh | Empty / no results | Validation / conflict | Pending / offline | Confirmed success / next step |
|---|---|---|---|---|---|
| Receiving queue and WRR detail | Queue/record skeleton; refresh retains safe row state | Distinguish no open WRRs from no search matches | Preserve form values; inline expected/actual and mapping errors; retry stale record | Disable server-only save/commit while offline; never claim queued commit | WRR saved/updated inline or office toast if still on form; link to receive workflow |
| CIPL import in WRR | File parse progress and busy review region | Explain no supported rows; retain original file and allow replace/retry | Row-level item/UOM/SPQ/lot errors; storage failure blocks proceeding without source evidence | Show exact step that needs connection; no success before upload and parse finish | Show parsed/reconciled row counts; import into WRR only after source retention and explicit review |
| Receiving pallet creation, split, placement | Manifest/location skeleton; scanner stays ready | No remaining WRR quantities; explicit completion and route back to queue | Per-item/lot quantity conservation, unavailable capacity, duplicate/stale/wrong Pallet ID/location; preserve draft | Physical confirmation and commit require online authority; offline scan observation must not imply inventory posted | Inline server-confirmed placement with Pallet ID, destination(s), and next pallet/WRR action |
| Master Inventory Stock View and Pallet Monitoring | Table/card skeleton and separately announced refresh | Differentiate no inventory/pallets from filter no-match | Failed location/content query is unavailable, never zero; stale manifest prompts reload | Read-only content may remain visible with stale indication; mutations disabled offline | Show current item→lot→location and pallet manifest; link from stock row to pallet detail |
| Pallet detail | Manifest and location distribution skeletons | Explicitly say no active contents only when confirmed; no allocation data is a read error | Show split quantity by destination from live allocation records; conflict prompts refresh | Retain last confirmed view with stale timestamp; no edit when offline | Show recorded contents, current locations, Pallet ID label/reprint history, lineage, and event history |
| Pick-list CRUD/index/review | List and detail skeleton; keep request context on save | Distinguish no assigned lists from filters with no results | Field/line errors inline; stale revision asks reload; role-gate actions with safe explanation | Creating/reallocating/approving is server-only; pause retains reservations per approved decision | In-context list state and reservation summary; non-physical office edits may use a concise toast only if no result panel exists |
| Picking and pause/resume | Keep scan input ready; skeleton only the changing allocation; announce progress | Explain no pick stops only when fully allocated/complete | Wrong/stale location or Pallet ID, partial count, short/damaged observation have explicit recovery and keep dispatch blocked as required | Pause is confirmed as paused only after server response; reservation remains held; resume revalidates | Inline progress, actual quantity and source remainder; confirmed resume routes to next allocation |
| Outbound pallet and dispatch | Manifest/verification skeletons; preserve current pallet | Explain when no outbound Pallet IDs exist yet | Duplicate/wrong/stale ID, missing/extra item-lot quantities, unresolved discrepancy, or blocked commit shown beside that pallet; no inventory change | Scan/count can be staged but final dispatch is online, atomic, and idempotent | Confirm exact committed quantity and list; receipt/label generation failure remains a separate retryable state |
| DRA import | File parse/review skeleton; retain review context | Explain unsupported/empty file and offer replace | Exact/high-confidence vs suggested matches visibly differ; unresolved rows block commit; source evidence must have an approved durable parent | Upload/parse/commit status separated; no client-only review described as imported | Archive original in Documents, linked to the pick-list ID, and show the list only after server confirmation |

## Tooltips, breadcrumbs, and toast coverage

| Pattern | Use on this scope | Do not use for |
|---|---|---|
| Business term tooltip | Office Stock View, pallet details, WRR/CIPL review, DRA review, and pick-list review for FIFO/FEFO, SPQ, Pallet ID, source lot/location, reserved/available quantity | Essential floor instructions or any information that must be seen before a physical action |
| Breadcrumb | WRR office detail/edit/print; pallet inventory detail; pick-list office detail/edit/print/receipt; DRA office review detail when a stable parent route exists | Active receiving, scanner, pick, or dispatch steps |
| Toast | Confirmed office-only edit/export/label reprint where the result is not already visible | Physical inventory changes, validation, unresolved import rows, offline blocks, or failures that require action |
| Inline status/alert | Scan result, current record status, physical commit, paused state, discrepancy, conflict, read error, and next required recovery | None of the above may be reduced to a toast-only message |

All messages use `specs/00-steering/error-message-writing-guide.md` and `lib/ui/user-messages.ts` for dynamic failures.

## Provisional design score and evidence limits

The pre-remediation source-only baseline was **11/20** (Accessibility 2/4, Performance 3/4, Theming 2/4, Responsive 2/4, Integrity 2/4). After the current source edits, the provisional manual score is **12/20**: Accessibility 3/4 (floor text and touch controls were raised on the reviewed routes; keyboard/screen-reader behavior remains unverified), Performance 3/4 (no performance-specific changes), Theming 2/4 (legacy color classes remain in parts of the reviewed screens), Responsive 2/4 (source uses single-column/reflow patterns, but no rendered device widths were inspected), and Integrity 2/4 (DRA source linking and dispatch recount-only contract improved; shortage recovery and state-aware CRUD remain incomplete). This is a source-only estimate, not a rendered or production score. Re-score after test and device validation.

Product Owner decisions received 2026-12-18: archive the original DRA in the
Documents page with its pick-list ID recorded; resolve an outbound quantity
discrepancy by recounting until the observation matches the confirmed picked
quantity. A supervisor cannot approve a changed quantity through this
reconciliation path. If a pick list does not yet exist when DRA review starts,
the import remains a draft until a durable pick-list ID is available and the
source archive succeeds.

Post-pick cancellation remains blocked pending a defined supervisor stock
disposition. Do not invent a return-to-location or adjustment transaction.

Current verification limits to record with any score:

- Static source inspection cannot verify 375/430px rendered layouts, contrast as actually rendered, browser zoom/200% text, keyboard/focus order, or screen-reader announcements.
- Scanner code paths can be simulated with keyboard input, but real camera permission/device behavior, HID scanner variants, thermal label printer output, and warehouse-floor lighting require manual device QA.
- SQL/migration correctness, RLS, concurrency, quantity conservation, and idempotency require real PostgreSQL integration checks; a unit/mocked test cannot substitute.
- Hosted Supabase/Vercel behavior and production data retention must not be inferred from local source review.

