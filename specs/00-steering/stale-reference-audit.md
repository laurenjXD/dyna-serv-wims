# Stale Reference Audit

**Date:** 2026-12-03  
**Status:** Read-only audit; fixes not applied  
**Scope:** Repository references that conflict with the current WIMS product, terminology, or visual/loading rules. Runtime/source scans were included; this is not a claim of authenticated browser verification.

## Summary

The repository does not currently have one unambiguous, implemented design system. The steering design documents conflict with each other, the shell feature spec contains both updated and legacy instructions, and the active Tailwind/runtime setup follows a third token/font configuration. This makes it unsafe to label every individual code value as definitively wrong until the source-of-truth conflict is resolved.

The strongest confirmed stale references are the abandoned Steel & Hazard/Fira-Outfit-Epilogue system, active use of retired chart fonts and old palette values, stale links to a missing `brand-design-system.md`, and loading guidance/code that still permits spinners despite the skeleton-only direction in the remediation plan.

## Priority 0 — Resolve conflicting active design-system sources

These are direct, current-source conflicts rather than merely old comments:

| Topic | Sources disagreeing |
|---|---|
| Heading font | `specs/00-steering/ui-ux-design-plan.md` §2 says DM Sans; `specs/00-steering/design.md` §2 and the 2026-08-14 revision entry say Etna Sans Serif. `specs/05-ui-shell-and-navigation/requirements.md` also says DM Sans, while its completed task record says Etna Sans Serif. |
| Colors and surface | `design.md` and the 2026-08-14 revision entry specify primary `#2563EB`, background `#FFF7ED`, text `#0F172A`, secondary text `#64748B`. `ui-ux-design-plan.md` instead specifies background `#F3F6FC`. `tailwind.config.ts` implements primary `#0A2FAE`, background `#EEF2FF`, text `#33414F`, secondary text `#66789A`, and error `#D40007`. |
| Font loading | Steering docs retire Inter and JetBrains Mono. `app/layout.tsx` still imports Inter and JetBrains Mono. `tailwind.config.ts` declares Etna/DM Sans/Avenir for headings, Glacial/Inter for body and labels, and JetBrains Mono for mono. |
| Runtime showcase | `/design-system` displays values derived from the current Tailwind palette, so it reflects implementation, not the conflicting palette in the steering system. |
| Feature task state | `specs/05-ui-shell-and-navigation/tasks.md` marks the font load complete and describes local Etna/Glacial font files, but current `app/layout.tsx` imports Inter/JetBrains Mono. The same task section leaves token, solid surface, blur-removal, and other foundation tasks unchecked. |

**Audit action:** designate one approved token/font source, reconcile `ui-ux-design-plan.md`, `design.md`, `05` requirements/design/tasks, `tailwind.config.ts`, `app/layout.tsx`, `app/globals.css`, and `/design-system`, then update the revision log. Until then, treat token mismatch findings below as confirmed drift against the documented rule but do not silently choose a replacement palette.

## Priority 1 — Active code references to retired visual systems

### Legacy Steel & Hazard palette and chart styling

The active charts still contain old literal palette values and/or old font families:

- `components/analytics/WaterfallChart.tsx`, `components/analytics/ScatterPlot.tsx`, `components/analytics/WeeklyTrendChart.tsx`
- `components/dashboard/FlowMovementChart.tsx`, `components/dashboard/DeliveryPerformanceChart.tsx`
- `components/reporting/MovementChart.tsx`, `components/reporting/MonthlyFlowChart.tsx`, `components/reporting/LocationOccupancyChart.tsx`, `components/reporting/DeliveryConformanceChart.tsx`
- `components/reports/ThroughputSection.tsx`, `components/reports/DeliveryPerformanceReport.tsx`, `components/reports/TradingMarginSection.tsx`
- `app/(authenticated)/reports/_components/VmiConsignmentSection.tsx`, `app/(authenticated)/reports/_components/SpatialAnalyticsSection.tsx`

Observed stale values include `#002060`, `#2E4094`, `#9A3412`, and `#1E293B`; observed legacy chart font declarations include Epilogue, Outfit, Roboto Mono, and Inter. Replace them with the final approved shared tokens/fonts after Priority 0 is resolved. SVG/chart-library style props need token constants or a documented exception.

### Active blur classes

The design guide says glass/blur surfaces are retired, but blur utilities remain in route/component markup. Examples found include `components/dashboard/DayAuditDrawer.tsx`, `components/floor/ScanDiscrepancyModal.tsx`, `components/ui/Modal.tsx`, `components/reports/*`, `components/profile/*`, `components/settings/*`, `app/(authenticated)/receiving/_components/CiPlImportModal.tsx`, `app/(authenticated)/inventory/_components/*`, `app/(authenticated)/billing-pricing/*`, and `app/(authenticated)/documents/_components/*`.

`app/globals.css` suppresses backdrop blur for office and party surfaces, but this does not establish that every occurrence is harmless: floor surfaces are excluded, portaled modal DOM may not inherit surface scoping, and some uses may not be rendered inside those selectors. Review computed behavior by screen before treating a class as dead. Update stale comments even where CSS currently neutralizes the effect.

### Old fonts in active source/comments

Search results show old font references in live chart styles and comments in `app/(authenticated)/transfers/[transferId]/page.tsx`, `app/(authenticated)/transfers/[transferId]/execute/page.tsx`, `app/(authenticated)/portal/inventory/page.tsx`, `app/(authenticated)/portal/orders/page.tsx`, `app/(authenticated)/approvals/[approvalId]/page.tsx`, `app/(authenticated)/pick-lists/[pickListId]/dispatch/page.tsx`, and `app/(authenticated)/receiving/[wrrId]/receive/page.tsx`. Correct live styles and misleading nearby comments after Priority 0. Comments that only document historical implementation should be marked as history or removed.

## Priority 1 — Broken design-system document links and stale agent instructions

`specs/00-steering/structure.md` identifies `ui-ux-design-plan.md` as the design source, but dozens of source comments/tests and at least one root task note link to `specs/00-steering/brand-design-system.md`, which is not present in the repository. The references are found in active files including `app/login/page.tsx`, `app/(authenticated)/approvals/*`, `app/(authenticated)/transfers/*`, `components/barcode/*`, `components/global/*`, `components/profile/*`, `components/analytics/KpiCard.tsx`, `components/dashboard/HomeDashboardHeatmapSection.tsx`, and `components/settings/InviteUserModal.tsx`, as well as barcode/profile/global tests. Repoint active guidance to the actual canonical document after Priority 0; preserve revision-log links that describe past decisions.

Agent guidance also contains retired system instructions:

- `.claude/agents/design-system-auditor.md`: Fira Sans, Outfit, Epilogue, Roboto Mono; old CTA/status red pair.
- `.claude/agents/frontend-builder.md`: old font roles and `#E30613`/`#002060` palette.
- `.claude/agents/project-scaffolder.md`: directs future scaffolding to the old four fonts and palette.

These are operationally harmful because they can create new stale UI and audit findings. Refresh them from the settled steering source.

## Priority 1 — Loading-state references that conflict with skeleton-only direction

The remediation plan now sets a skeleton visual standard in `specs/00-steering/design-system-audit-remediation-plan.md`, but the repository has not yet been reconciled to it:

- `specs/00-steering/ui-ux-edge-case-state-matrix.md` still allows “Skeleton or progress indicator.”
- `specs/03-offline-mode-and-client-storage/design.md` describes a blue spinner for sync state.
- `docs/USER_MANUAL.md` still lists `LoadingSpinner` as a general feedback component.
- `app/(authenticated)/loading.tsx`, `components/ui/LoadingSpinner.tsx`, `components/ui/Button.tsx`, and loading/pending branches in scanner, settings, inspection, inventory, billing, migration, dashboard, and sync components still render spinner-only feedback or plain loading copy. Not every rotating sync/progress affordance represents content loading; classify each state against the skeleton rule and retain truthful action status text for assistive technology.
- `components/ui/Skeleton.tsx` uses a low-contrast `bg-white/10` floor treatment while the current floor shell uses a white surface. Its animation also needs reduced-motion review.
- `app/(authenticated)/settings/loading.tsx` already uses skeletons, but its tokens/contrast/motion should be checked against the resolved design system.

Update the edge-case matrix, offline guidance, component manual, shell state contract, and every actual loading surface together. Keep error, empty, unavailable, offline, and confirmed-success states semantically distinct from loading.

## Priority 2 — Outdated product terminology in active content

The current terminology contract uses **Organization**, **Inventory Model**, **Organization Portal**, **Inspection**, and **Internal Supplies** in user-facing UI. Technical `parties`/`items`/`locations` identifiers remain valid and are not stale.

- `design-system/dyna-serv-wims/MASTER.md` still uses Party Portal and Daily Inspection in its route inventory and contains its older floor palette, font families, and glass rules. Mark it superseded or replace it with a pointer to the current source; do not leave it presented as the master guide.
- `specs/05-ui-shell-and-navigation/mockup.md` contained Fira Sans, Outfit, Epilogue, Roboto Mono, and old palette instructions. Those instructions have been removed and replaced with a superseded notice; the path remains for old links.
- `docs/user-manual/master-data-and-organizations.md` calls the internal-use flow “Internal Warehouse”; current user-facing terminology is Internal Supplies.
- `app/(authenticated)/inventory/page.tsx` and `components/dashboard/DayAuditDrawer.tsx` have stale “Daily Inspection”/“SKU Movements” comments or labels. `app/(authenticated)/billing-pricing/_components/TradingRateCardsTable.tsx`, `app/(authenticated)/inventory/_components/StockViewFilterableRegister.tsx`, receiving line items, and related components expose “SKU” in copy. Replace only user-facing entity terminology; retain customer/vendor part-number fields and quoted historical decisions where SKU is a legitimate external identifier.
- `design-system/dyna-serv-wims/MASTER.md` and old `docs/superpowers/plans/*` contain historical route/product names. Because they are dated records, mark them archived/superseded rather than editing historical narrative.

## Historical references — preserve, label clearly

The dated `docs/superpowers/plans/2026-08-12-*` documents describe the then-current Steel & Hazard proposal and cite the missing design guide. `specs/00-steering/revision-log.md` also necessarily contains old fonts, colors, names, and decisions. Do not rewrite these records as if the old state never existed. Add an archive/superseded banner or a current-source pointer where those files are still likely to be read as instructions.

Likewise, older revision-log statements that use “Daily Inspection,” “Party Portal,” or SKU are historical records; the current terminology contract already clarifies their replacements.

## Specs-folder cleanup completed (2026-12-03)

- Removed `specs/25-stock-intake-and-scanning/implementation-plan.md`: it described Stock Count as future work even though migration `0068`, cycle-count actions/queries, the Master Inventory tab, and user/system documentation show the feature in the repository.
- Renamed the remaining approved feature package to `specs/26-stock-count-and-reconciliation/`. The old `25-stock-intake-and-scanning` folder name no longer described its approved scope and collided with `25-warehouse-map-visualization`.
- Updated the Stock Count tasks to record implementation present in the source and leave feature-specific automated/browser verification open. No tests were run, and there were no cycle-count-specific test files in the source scan.
- Added the feature to the active delivery map with runtime and verification status distinguished.
- Replaced the old `specs/05-ui-shell-and-navigation/mockup.md` body with a superseded notice because its visual/font examples were obsolete; retained the path because the revision log cites it as historical design evidence.
- Replaced the old `specs/00-steering/implementation-kickoff.md` schedule with a superseded notice because it claimed every spec was Approved and its phase sequence was no longer the live work plan. `CLAUDE.md` still links to this path, which now redirects readers to the Gantt and owning `tasks.md`.

Other draft/input/implementation artifacts were not removed just because they are old. Their contents may still be useful or referenced, and no clear superseding owner was established in this pass. Examples include `07` raw input notes and proposed scan/putaway flow, `12` billing source notes/pipeline, the billing workstream plan referenced by the Gantt, and the implemented settings plan with deployment follow-ups.

## Remaining stale or conflicting active spec content

These are documented for feature-owner reconciliation. I did not rewrite approved feature contracts as if their review state had automatically changed:

| File | Finding | Treatment |
|---|---|---|
| `specs/00-steering/ui-ux-design-plan.md`, `specs/00-steering/design.md`, `specs/05-ui-shell-and-navigation/{requirements,design,tasks}.md` | Heading fonts conflict (DM Sans vs Etna); the UI plan background differs from `design.md`; the `05` task's completed local-font claim conflicts with current `app/layout.tsx` imports. | Resolve as one cross-cutting design amendment; preserve the approval gate. |
| `specs/08-outgoing-withdrawal-and-two-stage-commitment/requirements.md` | Uses `#F3F6FC` and DM Sans, while current `design.md` / feature specs also cite `#FFF7ED` and Etna. | Reconcile when visual source is settled; `08` files include pre-existing user edits, left untouched. |
| `specs/10-pick-list-and-acknowledgement-receipt/design.md` | Printable-document section still specifies old `#002060` plus Fira Sans, Outfit, Epilogue, and Roboto Mono. | Update the document typography/palette section as a feature-level amendment; `10` files include pre-existing user edits, left untouched. |
| `specs/16-reporting-and-analytics/design.md` | Movement-history rows still specify Outfit and Roboto Mono after those families were retired by the steering design direction. | Reconcile with the resolved font decision. |
| `specs/03-offline-mode-and-client-storage/design.md` | Syncing connectivity state still mandates a blue spinner. | Reconcile with the skeleton loading rule and distinguish content loading from a live sync-status indicator. |
| `specs/11-transfer-and-inspection/{requirements,tasks}.md` | User-facing “Daily Inspection” terminology remains in active headings/tasks although the glossary standardizes the UI label to “Inspection.” | Rename UI-facing references while preserving descriptive context for aging inspections. |


## Audit limits and worktree note

This audit used repository-wide text searches and read the key steering, shell, runtime, and loading references. It did not claim a completed signed-in visual inspection of every route/role/state. User worktree already contains unrelated modifications in inventory/pick/dispatch specs and code; no pre-existing changes were edited. No implementation code or unrelated files were changed by this audit. The previously created `design-system-audit-remediation-plan.md` remains a draft delivery plan, not an approved feature spec.

## Recommended cleanup order

1. Resolve and record the canonical visual tokens/fonts and hierarchy.
2. Update `05` and stale agent instructions; replace broken references to the missing guide.
3. Migrate active runtime chart colors/fonts and confirm all blur classes are actually neutralized or removed.
4. Reconcile every runtime loading state and related loading docs with skeleton-only presentation.
5. Sweep active user-facing terminology, then label dated plans/guides as superseded.
6. Continue the separate authenticated route-by-route visual review using role and viewport coverage in the remediation plan.
