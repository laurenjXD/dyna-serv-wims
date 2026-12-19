# Shared UI board components — amendment draft (2026-12-10)

**Status: Draft. Not approved for code.** Per `implementation-brief-2026-12-10.md` (approval gate, WP9–WP11), no application code may be written until this amendment is approved by both sign-offs and its items are added to the owning specs (`05`, `03`) as approved `tasks.md` items.

**Product Owner sign-off:** _pending_
**Second approver sign-off:** _pending_

## 1. Request

The Product Owner asked that every screen use one shared component set: data tables, calendar/date popups, modals, toasts, and breadcrumbs, applied everywhere. This draft defines what "board UI" means for this repo and lists what must be approved before code.

**Working assumption (confirm):** "board UI" means the approved visual system in `specs/00-steering/design.md` and the 2026-12-03 proposals (`design-system-proposal-2026-12-03.md`, `data-table-design-proposal-2026-12-03.md`). If you meant a specific external kit (for example a Figma file or a third-party library), say so and this draft will be revised.

## 2. Components in scope

| Component | Existing file | Contract (summary) | Governing source |
|---|---|---|---|
| Data table | `components/tables/DataTable.tsx` | Native `<table>` semantics, toolbar, sort, filters, pagination, row actions, responsive row, shared loading/empty/error states | data-table proposal §2–§7 |
| Calendar / date popup | `components/ui/DatePickerField.tsx` (existing popup calendar: weekday grid, month/year navigation) | Audit against the contract: keyboard grid navigation (arrow keys, Home/End, PageUp/PageDown), min/max bounds, announced selected date, touch target ≥ 44px office / ≥ 56px floor | this draft §4 (open) |
| Modal | `components/ui/Modal.tsx` | Focus entry, containment, restoration, accessible name, close target ≥ 44px office / 56px floor | brief WP9; remediation §3 |
| Toast | none yet | Non-blocking status message; success appears only after server confirmation; never the only place an error is shown | error-message-writing-guide.md; this draft §4 (open) |
| Breadcrumbs | none yet | Route-aware trail, last item is current page (`aria-current="page"`), keyboard reachable, collapses on floor width | `05` navigation; this draft §4 (open) |
| Skeleton / loading | `components/ui/Skeleton.tsx`, `LoadingSpinner.tsx` | Content-shaped skeletons with `aria-busy` and visually hidden status text | brief rule 7, WP9 |

Existing primitives (`Button`, `Input`, `Select`, `Badge`, `StatusBadge`, `Tabs`, `Tooltip`, `TablePagination`) are reused, not duplicated (proposal §2).

## 3. Acceptance rules (apply to every component above)

- Tokens only: no raw hex in components (brief rule 8).
- Floor screens: one primary action, full width, ≥ 64px high, bottom third of the screen; no backdrop blur or glass.
- Every error shows what happened, why, and the next action (error-message-writing-guide.md). Success copy appears only after server confirmation.
- WCAG 2.1 AA: visible focus, text plus icon (never colour alone), keyboard parity with touch.
- Tests: Vitest for state and copy; Playwright for modal focus trap/restore and calendar keyboard use; a Playwright screenshot per floor and office breakpoint.

## 4. Decisions needed before code (open)

1. **Radix Dialog for the modal (WP9, "U1").** Not installed. Approve adding `@radix-ui/react-dialog`, or specify a different focus-management approach.
2. **Calendar popup.** `DatePickerField` already exists and no date-picker library is installed. Choose: extend `DatePickerField` to the contract above, or replace it with a library (for example `react-day-picker`). Approve the choice and the bounds/timezone rule (Asia/Manila business date).
3. **Toast.** No toast component exists. Approve a single toast region (placement, duration, whether errors persist until dismissed).
4. **Breadcrumbs.** Approve the trail source (route registry in `05`) and the floor-width collapse behaviour.
5. **Table architecture.** Approve the data-table proposal's shared architecture and token starting values (proposal §11).
6. **Source of truth.** Approve the design-system proposal's source of truth, tokens and fonts, and staged rollout (design-system proposal §9).

## 5. What is blocked

- No component code for the five components above until items 1–6 are approved.
- The floor and office screen work (WP10, WP11) follows the same gate.
- The 2026-12-03 proposals each state "No production code has been changed." That remains true.

## 6. Next steps once approved

1. Add the approved items as `tasks.md` entries in `05` (shell, breadcrumbs, toast region) and `03` (table, date picker, modal), each with its own sign-off.
2. Write failing tests first for each item (RED), then implement (GREEN), then verify (Playwright for flows).
3. Log the approval in `specs/00-steering/revision-log.md`.
