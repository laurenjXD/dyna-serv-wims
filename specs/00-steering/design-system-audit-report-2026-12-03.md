# Design System and UI Audit — 2026-12-03

**Status:** Source audit complete; authenticated visual verification outstanding  
**Scope:** All 75 `app/**/page.tsx` routes, shared UI foundations, relevant steering references  
**Change type:** Documentation only. No application code or feature contracts changed.

## Executive summary

The current implementation has a defined visual system, but it is not applied consistently. The most urgent issues affect warehouse floor use: text and controls below the approved minimum sizes, translucent/blurred surfaces, and small mobile navigation labels. Shared components also create system-wide risk: a spinner-based loading API is still used, skeletons do not fit the current white floor surface, dialogs do not manage focus, and pagination controls are too small.

The authoritative steering plan specifies DM Sans and Glacial Indifference with a blue-gray palette. The runtime Tailwind configuration instead defines different colors and font families, while the root layout loads Inter and JetBrains Mono. An older `design-system/dyna-serv-wims/MASTER.md` describes another, conflicting direction. These references need reconciliation before code changes.

The user's direction is explicit: **every visible loading state must use skeleton UI**. This is carried forward as a proposal requirement, including inline, route, modal, upload, and action-pending states. Accessible status announcements remain required; they are not a substitute for the skeleton visual.

## Audit method and limits

- Enumerated the 75 route page files under `app/` and reviewed route families and shared UI sources, including `components/ui`, shell/navigation, route loading boundaries, and current design references.
- Compared source against `specs/00-steering/ui-ux-design-plan.md`, `error-message-writing-guide.md`, and the current repository steering decisions.
- This is a source audit, not a claim that every runtime state was visually observed. The local app exposed the sign-in surface only; there was no authenticated test session or safe seeded role account available. Role-gated content and real loading transitions therefore need authenticated browser review before marking fixes verified.
- Impeccable was not available as a local command or connected tool. The repository's UI-UX Pro Max guidance and design-system-auditor guidance were used instead.
- No tests were run. This turn produces audit/proposal documentation only.

## Route coverage

The inspected route inventory spans:

| Route family | Screens included |
|---|---|
| Public and shell | `/login`, `/accept-invite`, authenticated root, dashboard, `/design-system`, profile, sync |
| Approvals | queue and approval detail |
| Billing and pricing | billing, pricing, contracts (list/create/detail/rules), trading policies, VMI, VMI contracts/periods/details/permits, SOA list/detail |
| Documents and reports | documents, reports |
| Enrollment and portal | enrollment; portal home, orders, notifications, labels, inventory, documents |
| Inspection and transfers | inspection list/detail; transfers list/create/detail/execute/inspect |
| Inventory and pick/dispatch | inventory, pick-list list/detail/edit, pick, dispatch, receipt, print |
| Receiving | queue/list, create, WRR detail/edit/pre-alert/receive/receipt/print |
| Master data | parties list/create/detail/edit; items list/create/import/detail/edit; locations list/create/bulk/detail/edit |
| Settings and migration | settings/general/security/team; migration and success |

Parameterized routes were reviewed at their source templates. This inventory does not imply every role-dependent rendering or all runtime states were browser-observed.

## Findings

### P0 — Resolve the visual source of truth before implementation

1. `specs/00-steering/ui-ux-design-plan.md` is the current steering reference and specifies primary `#2563EB`, background `#F3F6FC`, text `#0F172A` / `#64748B`, DM Sans headings, and Glacial Indifference body/UI text.
2. `tailwind.config.ts` defines a separate palette (including primary `#0A2FAE`, background `#EEF2FF`, text `#33414F` / `#66789A`) and Etna/DM/Avenir plus Glacial/Inter font stacks.
3. `app/layout.tsx` loads Inter and JetBrains Mono, so the configured font families are not reliably realized. The font weights in use also need a verified asset/weight map.
4. `design-system/dyna-serv-wims/MASTER.md` contains a third, older design direction and conflicts with the newer steering plan.

**Impact:** Screens can look materially different depending on which token/font source a component uses. Fixes should adopt the steering plan as the proposed baseline and retire/update stale examples only after approval.

### P1 — Floor usability and readability

- `components/global/ShellNavigation.tsx` uses 11px mobile navigation labels.
- Receiving/putaway source contains 11px, 12px, and 14px floor text, including helper/metadata/warning content.
- Receiving's sticky action and the scan discrepancy modal use blur/translucent treatment on floor flows.
- Dispatch primary action is 56px, below the documented 64px floor primary target; checklist copy and controls include 12/14px text and targets as small as 36px.
- Pick flow includes controls of 44/48px and a table pattern inside an operational floor flow.
- The scan discrepancy modal's floor actions are 44px.
- `TablePagination` uses compact 32px controls and may appear in shared floor-accessible routes.

**Impact:** Touch accuracy, scanning speed, and readability are weakest on the handheld workflows that the steering plan prioritizes.

### P1 — Shared accessibility foundations

- `text-grey` / `text-secondary` currently resolves to `#66789A`; measured contrast against white is about 4.45:1, just below WCAG AA's 4.5:1 threshold for normal text. It is also far below the steering plan's stated 7:1 target for time-critical floor instructions.
- `components/ui/Modal.tsx` exposes dialog semantics but lacks focus entry, focus containment, focus restoration, and a guaranteed accessible name when no title is supplied. Its close target is compact. The backdrop uses blur, which must not carry into floor dialogs.
- Shared icon-only controls, labels, keyboard states, and responsive reflow need route-level verification after shared fixes.

### P1 — Loading states: skeleton UI everywhere

- `app/(authenticated)/loading.tsx` uses a spinner and loading text. The settings loading boundary has skeletons, but needs the common token, contrast, and motion treatment.
- `components/ui/LoadingSpinner.tsx` exposes a spinner status and `components/ui/Button.tsx` uses spinner-based pending feedback.
- `components/global/ShellStateView.tsx` has text-only loading/progress presentations.
- `WorkflowState` already has a skeleton loading kind; keep and standardize it.
- The current `Skeleton` floor variant uses `bg-white/10`; on the current white floor surfaces this is too faint. `animate-pulse` is not explicitly motion-safe.
- Only two route-level `loading.tsx` boundaries exist; all inline fetch, upload/parse, modal, and action-pending states also require review.

### P1 — Tables are implemented through multiple patterns

- A shared TanStack-backed `components/tables/DataTable.tsx` already exists, but source search found table markup/infrastructure references in 78 files. Many screens still own native table markup and styling, alongside the shared `TablePagination` / `UrlTablePagination` and responsive enhancer.
- Search hits include actual business tables (inventory, receiving, outgoing, approvals, billing, documents, portal, reports, settings) as well as print/document artifacts, chart screen-reader alternatives, and layout/CSS helpers. They need classification by purpose before migration; printing and chart text alternatives should not be forced into an interactive data-table API.
- Distinct responsive patterns exist, including desktop-only table + separate mobile rendering and horizontal scroll. The per-table column priorities and data-preservation/focus behavior need a dedicated coverage matrix before any consolidation is called complete.
- Some source examples use tiny print typography intentionally, which must be evaluated as document output separately from interactive floor/office tables.

The companion [data-table proposal](data-table-design-proposal-2026-12-03.md) includes the 78-file source scan register and the proposed shared architecture. The scan is not a claim that all 78 candidates have been behaviorally verified.

**Required direction:** Every visible loading state is content-shaped skeleton UI. A concise visually hidden status/live announcement and `aria-busy` remain; those are accessibility semantics, not a competing visible loading treatment. Do not skeletonize terminal errors, offline/unavailable states, or empty results. Keep scanner input ready and never let a skeleton imply a scan or physical-commit success.

### P2 — Token and example consistency

- Replace scattered literal brand/status colors with semantic tokens once the canonical palette is approved; chart marks and SVG labels must use the same tokens.
- Update `/design-system` examples to demonstrate actual approved typography, sizing, contrast, states, and loading behavior.
- Ensure status meaning uses labels/icons as well as color and that all state copy follows `error-message-writing-guide.md`.

## Recommended order

1. Approve one token/font source and resolve conflicting reference documents.
2. Fix shared tokens, skeleton primitives, shell navigation, modal accessibility, and pagination.
3. Remediate floor-critical receiving, pick, dispatch, inspection, and scan recovery screens.
4. Complete all route-family inline state and responsive sweeps.
5. Conduct authenticated visual review by role and viewport, then record evidence and actual verification.

See [design-system-proposal-2026-12-03.md](design-system-proposal-2026-12-03.md) for the proposed target system and staged plan, [brand-alignment-audit-2026-12-03.md](brand-alignment-audit-2026-12-03.md) for the logo/palette comparison and recommendation, and [data-table-design-proposal-2026-12-03.md](data-table-design-proposal-2026-12-03.md) for the responsive table architecture and source register. The existing [design-system-audit-remediation-plan.md](design-system-audit-remediation-plan.md) holds the detailed loading standard and acceptance criteria.
