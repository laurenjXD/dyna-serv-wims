# BoardUI component mapping (draft, unapproved)

Status: **Draft. Not approved. No application code may follow this document** until the owning `tasks.md` files are `Status: Approved` with both sign-offs (CLAUDE.md gate) and the decisions in `boardui-adoption-amendment.md` (U2 reversal, React Aria vs Radix, Tailwind v4 timing, licence tier) are recorded.

Source inventory: the BoardUI navigation list supplied by the Product Owner on 2026-12-10 (61 free, 45 Pro). Free/Pro tags come from that list. Registry source, dependencies and licence terms per component are **not yet verified**; the BoardUI MCP server was registered on 2026-12-10 but its tools load only in a new session.

## 1. Surface-to-component mapping

| Our surface (current code) | BoardUI component (tier) | Notes |
|---|---|---|
| Data tables: `components/tables/DataTable.tsx`, `*FilterableTable.tsx`, ledgers in `billing-pricing`, `outgoing`, `documents`, `pick-lists`, `portal` | Table (free), Data Table (free), Data Grid (free) | Table for simple lists; Data Table for sort/filter/select; Data Grid for dense ledgers. Mobile card fallback (`MobileDataCard`) stays ours until the floor rules are checked. |
| Pagination: `TablePagination`, `UrlTablePagination` | Pagination (free) | URL-state behaviour stays in our wrapper. |
| Date fields: `DatePickerField`, `FilterDateInput` | Date Picker (free), Date Calendar (free); Calendar block (Pro) | Our popup calendar already has weekday grid and month/year navigation; keep only if BoardUI's keyboard and touch-target behaviour passes the audit. |
| Modals: `Modal`, `ItemDetailModal`, `OpeningStockImportModal`, settings dialogs | Modal (free), Settings Modal (block, free) | Dialog primitive choice depends on the React Aria vs Radix decision (WP9 U1). |
| Alerts and feedback: `Alert`, inline success/error copy | Toast (free), Notification (free), Notification Center (block, free) | Toast region is undecided. Copy must follow `error-message-writing-guide.md`. |
| Breadcrumbs | Breadcrumb (free) | We have no shared breadcrumb component today. |
| App navigation shell: `(authenticated)` layout, sidebar | Sidebar (block, free) | Must keep floor-priority nav rules from `ui-ux-design-plan.md` §3. |
| Dropdowns and filter selects: `Select`, `FilterSelect`, `SearchInput` | Select (free), Combobox (free), Dropdown (free), Search Field (free) | Combobox for long item and party lists. |
| Hierarchy (locations, nested filters) | Tree View (free), Context Menu (free) | Locations are a hierarchy; no tree component exists today. |
| Tabs: `Tabs`, inventory and billing tab sets | Tabs (free), Segmented Control (free) | Segmented Control for two-to-three option switches. |
| Buttons, links, grouped actions: `Button` | Button (free), Button Group (free), Link Button (free) | `button.tsx` (about 9 KB) was checked earlier; it needs `cx` and `directional-icon`. |
| Badges and status chips: `Badge`, `StatusBadge` | Chip (free), Tag Group (free) | Status semantics (e.g. `cancelled`, `allocated`) stay ours; only the visual shell changes. |
| Inputs: `Input`, `Textarea`, `Checkbox`, `Radio`, `Switch`, `Slider` | Input, Textarea, Checkbox, Radio, Switch, Slider (all free) | Number Field and Time Field (free) for quantity and time entry. |
| Floor file and scan entry | File Upload (free), Input OTP (free) | Barcode scanning flows stay custom (see §2). |
| Loading and empty: `LoadingSpinner`, `Skeleton`, `EmptyState` | Spinner, Skeleton, Progress (free) | `EmptyState` copy must follow the error-message guide. |
| Tooltips | Tooltip (free) | Must not be the only way to show required information on a floor screen. |
| Avatars and profile | Avatar (free) | `app/(authenticated)/profile`. |
| Login and invite screens | Auth Card (block, free) | `app/login`, `app/accept-invite`. |
| Dashboard KPI tiles: `StatCard`, `dashboard` | Stat Cards (block, free), Revenue Chart (free), Orders Chart (free) | Other charts (Area, Bar List, Heatmap, etc.) are Pro. Dashboard reverses approved decision U2 (own components plus Recharts). |
| Dashboard and home templates | Home Dashboard (template, Pro) | Template-level; would need the Pro licence. |
| Settings pages: `app/(authenticated)/settings` | Settings Modal (block, free); Notification Settings and Team Settings (templates, Pro) | Template use needs a licence decision. |
| Team and account pages | Team Members, Account Settings (templates, Pro) | Pro. |
| Inspection and reporting charts | Line Chart, Bar List, Heatmap, Funnel, Radial (Pro) | Pro; Recharts remains the free default. |

## 2. Pro items replaced by free components (no licence needed)

Scope rule: only visual components change. Every business process, state machine, permission check, and calculation stays exactly as it is.

| Pro item | Free replacement | Notes |
|---|---|---|
| Calendar block | Date Picker, Date Calendar (free) | Popup calendar only. |
| Area, Bar List, Heatmap, Funnel, Radial, Line, and other Pro charts | Recharts (already the default under U2), styled with our tokens | Free Revenue Chart and Orders Chart may be used directly if their look suits the dashboard. |
| Home Dashboard template | Stat Cards block, Revenue Chart, Orders Chart (free) | Built from free blocks, not the template. |
| Settings templates (Notification Settings, Team Settings, Account Settings, Company Settings) | Settings Modal block, Sidebar block, Switch, Checkbox (free) | Built from free blocks, not the templates. |
| Team Members template | Data Table, Avatar, Modal (free) | Built from free blocks, not the template. |
| Billing, Integrations, Support, Project Board, Multi-agent Chat, AI Chat, other Pro templates | Not in current scope | Not used unless a future spec needs them. |

## 3. Keep the process; swap only the visual shell

Each item keeps its existing logic unchanged. The listed free components only replace the visible parts.

| Area | Logic kept as-is | Visual shell (free BoardUI) |
|---|---|---|
| Barcode and QR scan flows | Scan matching, confirm-by-scan rules, per-line verification | Input (entry), Button (primary action), Toast (scan result) |
| Print templates | Print layouts and document content | Plain print CSS. BoardUI is a screen library, so it doesn't apply to print. |
| Workflow state machines (receiving, picking, dispatch, transfers) | All transitions and guards | Tabs or Chip to show the current step. BoardUI has no stepper, so the step indicator is styled in our own CSS. |
| Offline queue and sync | Queue, retry, and Tier 1 / Tier 2 split | Notification or Toast for status; our own banner for offline state |
| Approval, pricing and FIFO/FEFO allocation | All calculation and approval rules | Only the tables, buttons and modals around them change, using the free components |
| Domain status badges | Status values and their meaning (e.g. `cancelled`, `allocated`) | Chip or Tag Group; wording stays under `error-message-writing-guide.md` |

## 4. Keep custom (no BoardUI equivalent)

- Print templates and their document content.
- The state-machine logic for receiving, picking, dispatch and transfers.
- The offline queue and sync logic.
- Anything carrying Tier 2 logic (approval, pricing, FIFO allocation).

## 5. Blockers before any of §1 can ship

1. **Tailwind v4.** BoardUI's theme (`globals`, `theme`, `typography`) and the CLI's `init` assume Tailwind v4. We are on Tailwind 3.4. Upgrading touches styling everywhere.
2. **React Aria vs Radix.** The CLI's `init` installs `react-aria-components`. WP9 (approved intent, not approved for code) chose Radix Dialog for the modal (U1).
3. **Dashboard reverses U2.** U2 chose own components plus Recharts with no admin template.
4. **Licence tier.** 45 items are Pro. Decide whether to buy a licence, and per component if partial.
5. **Official repo.** npm metadata points to `mertcanesmergul/boardui`; the Product Owner gave `BoardUI/boardui`. Confirm before copying any source.
6. **Approval gate.** Each affected feature's `tasks.md` must be `Approved` with both sign-offs before any component is copied in.
7. **Floor-priority rules.** Each mapped component must pass the touch-target, hover-vs-press, single-primary-action and no-glassmorphism rules in `ui-ux-design-plan.md` §3 before it is used on a floor screen. Run `design-system-auditor` on each component.

## 6. Verification still to do (no code yet)

- Obtain the full registry source for each component in §1 through the BoardUI MCP server in a new session, or from the Product Owner, and record file paths, dependencies and licence per component.
- Check each free component against `ui-ux-design-plan.md` and the WCAG notes in the shared-UI amendment.
- Decide per surface whether to adopt BoardUI, keep our component, or defer.

## Revision history

- 2026-12-10: first draft from the BoardUI navigation list and a read of current `app/` routes and `components/ui/`.
