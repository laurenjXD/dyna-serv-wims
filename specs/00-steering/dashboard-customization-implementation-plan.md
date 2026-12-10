# Customizable Dashboard — Implementation Plan

**Status:** Proposed — planning only; no implementation or migration is authorized
**Prepared:** 2026-12-10
**Scope:** Personal, widget-based customization of the authenticated office dashboard

This plan turns the requested customizable dashboard into an approval-ready
implementation sequence. It does not replace the required owning feature
specification or its `requirements.md` → `design.md` → `tasks.md` approval.

## 1. Repository findings and scope boundary

The current application has three related but distinct surfaces:

| Surface | Current owner | Plan treatment |
|---|---|---|
| `/` | `05-ui-shell-and-navigation` operational landing page | Primary target for personal dashboard layout and title customization. |
| `/dashboard` | Legacy alias to `/` | Preserve the alias; do not create a second dashboard configuration. |
| `/reports` | `16-reporting-and-analytics` | Remains the read-only analytics/reporting surface. Financial and margin views stay here and remain capability-gated. |
| `/portal` | Organization Portal | Excluded from this shared internal dashboard configuration. It requires a separate scoped portal decision. |

The office dashboard currently composes `OfficeLanding` and
`OperationsDashboard`. Existing reusable pieces include `DashboardHeader`,
`KpiGrid`, `FlowMovementChart`, `DeliveryPerformanceChart`,
`LocationOccupancyChart`, `WeeklyTrendChart`, `ActivityHeatmap`,
`RecentActivityFeed`, and the query layers under `lib/analytics/queries/` and
`lib/db/queries/`.

The root route already resolves the session presentation tier. Floor users
receive a floor-priority summary and scan-oriented navigation rules; office
users receive the richer dashboard. Editing, drag-and-drop, and resizing are
therefore proposed for the office tier only. Floor presentation remains a
stable, single-column operational view, and active scan loops never expose the
dashboard editor.

There is no existing per-user dashboard configuration table. `user-settings`
currently stores only same-device `localStorage` preferences, while
`system_settings` is global Administrator-controlled configuration. Neither is
appropriate for a personal, cross-device dashboard layout.

## 2. Proposed product contract

### View mode

- The default mode for `/`.
- Renders the signed-in user's saved layout, or the canonical default layout
  when no customization exists.
- Displays the dashboard title and optional description.
- Does not expose drag handles, resize handles, destructive widget controls, or
  accidental layout mutations.
- Each widget keeps its existing data authorization, loading, empty, and
  unavailable behavior.

### Edit mode

- Entered with an `Edit Dashboard` action only when the user holds the approved
  dashboard-customization capability.
- Shows `Add Widget`, widget configuration controls, drag handles, resize
  handles, `Save Changes`, `Cancel`, and `Reset to Default`.
- Keeps all edits local until `Save Changes` succeeds.
- Warns before browser navigation, refresh, route changes, or sign-out when
  unsaved edits exist.
- `Cancel` discards the draft and returns to the last saved layout.
- `Reset to Default` requires confirmation, then restores the canonical
  versioned default configuration after server confirmation.

Customization changes presentation only. It cannot create, edit, reserve,
receive, dispatch, price, approve, reconcile, or otherwise mutate inventory or
workflow records.

### Authorization recommendation for approval

Introduce a dedicated `dashboard.customize` capability rather than reusing a
reporting or financial capability. The initial grant should be decided in the
`02-rbac-roles` amendment; the recommended first release is Supervisor and
Administrator for the office dashboard. The root route remains readable
without this capability, as required by `05`.

The editor must not expose a widget merely because the user can edit the
dashboard. Each widget definition declares its required capability and any
Organization/Inventory Model scope. The server rechecks that capability before
loading widget data and before saving the configuration.

## 3. Data and widget architecture

### 3.1 Allowlisted widget registry

Create a typed registry owned by the dashboard feature. A registry entry
contains:

- stable widget key and user-facing label;
- supported presentation formats;
- default and permitted grid dimensions;
- settings schema and default settings;
- required capability and optional scope requirements;
- server-side data loader or a declaration that the widget is static;
- route/action behavior, if applicable.

The persisted configuration stores keys and data, never executable code, SQL,
component names supplied by the client, arbitrary URLs, or arbitrary HTML.
Unknown, retired, malformed, or newly unauthorized widget entries are rejected
on save and rendered as a recoverable unavailable state if encountered in an
older saved configuration.

### 3.2 Initial widget inventory

The following is the proposed first-pass inventory. It must be confirmed by a
query audit and formal feature-spec approval before implementation. Labels use
the repository's canonical terminology.

| Widget | Format | Existing source to reuse | Access rule / note |
|---|---|---|---|
| Stock Health Summary | KPI cards | `getInventoryKpis()` and canonical inventory read models | `reporting.read`; use named metrics such as Total Lots in Stock, Total Committed Qty, and Low Stock Items Count. Do not invent an ambiguous “Total Inventory” calculation. |
| Receiving Volume | KPI/bar/line | `wrr_documents`, `inventory_transactions`, existing receiving analytics | `receiving.view` plus any reporting scope required by the query. |
| Outgoing Volume | KPI/bar/line | `pick_lists`, dispatched `inventory_transactions`, existing outbound analytics | `pick_list.read`; allocated work must not be presented as dispatched movement. |
| Low Stock Items | KPI/table | `getInventoryKpis()` and `lot_inventory_totals`-backed queries | `reporting.read`; preserve the existing reorder-level rule. |
| Recent Receiving | activity list/table | `listRecentWrrDocuments()` | `receiving.view`; use genuinely recent ordering. |
| Recent Outgoing | activity list/table | dispatched outbound ledger query or a new bounded adapter | `pick_list.read`; do not reuse an oldest-first work queue as “recent.” |
| Location Occupancy | bar/donut | `getDashboardLocationOccupancy()` | Authorized warehouse analytics only; preserve CBM/location semantics. |
| Inventory Model Summary | bar/donut | existing flow-partition analytics | `reporting.read`; label the UI “Inventory Model,” never “Flow Type.” |
| Stock Movement Trend | line chart | `getDashboardMonthlyFlow()` or the approved movement query layer | `reporting.read`; date range is server-validated. |
| Pick List Summary | KPI/table | `listPickLists()` and commitment state queries | `pick_list.read`; status names remain canonical. |
| Recent Activity | activity list | Existing merged receiving/pick activity assembly | Render only records the current session may read. |
| Quick Access | shortcut list | Capability-filtered internal route registry | No data query; links are allowlisted and capability-filtered. |
| Announcement / Notes | text | User-owned plain text in dashboard configuration | No arbitrary HTML or external navigation. |

`Inventory by Classification`, `Inventory by Location` as a stock breakdown,
and any financial valuation widget require a separate data-source verification.
They must not be implemented from guessed joins or from client-side aggregation.
Financial widgets, if later approved, belong to `/reports` and require
`reporting.financial_read`; they are not part of the operational `/` default.

All inventory aggregates must continue to use the approved canonical read
models, especially `lot_inventory_totals`, rather than adding raw
`lot_location_balances` aggregation in components or widget loaders.

### 3.3 Query execution

- Load the saved configuration in the server route.
- Resolve the effective widget list against the server-side registry.
- Batch compatible data loaders with `Promise.all` and request-local memoization.
- Pass pre-aggregated, typed data to client-side visual components.
- Do not issue one browser request per widget or allow a client filter to
  replace an authorized server predicate.
- Keep each widget independently bounded so one slow or failed source does not
  block unrelated widgets.
- A failed read remains unavailable; it must never become zero, fake data, or a
  misleading empty state.

## 4. Persistence and database security

### 4.1 Proposed storage model

Add a dedicated personal configuration table through a sequential migration,
with the exact migration number selected only after checking the live migration
register. Proposed shape:

```text
dashboard_configurations
  id                 uuid primary key
  user_id            uuid not null unique references user_profiles(id)
  title              varchar(...) not null
  description        text nullable
  widgets            jsonb not null
  schema_version     integer not null
  is_customized      boolean not null default true
  created_at         timestamptz not null default now()
  updated_at         timestamptz not null default now()
```

Each `widgets` entry contains only validated data:

```text
{
  instanceId,
  widgetKey,
  displayTitle,
  layout: { x, y, w, h },
  settings: { ...widget-specific fields... }
}
```

A single row keeps save/reset atomic and avoids a second table for a document
that is replaced as one user-owned configuration. The JSON structure is
validated by a shared discriminated Zod schema and normalized server-side;
database checks should enforce ownership, non-null JSON, schema version, and
reasonable size limits. No `warehouse_id` is introduced.

New users receive the versioned default configuration without requiring a
write. On first save, the server creates the row. Reset writes the canonical
default configuration with `is_customized = false`, preserving an observable
`updated_at` and avoiding a read/write race around row deletion.

### 4.2 RLS and server authorization

The migration must:

- enable and force RLS;
- grant authenticated users only the minimum table operations needed;
- allow `SELECT`, `INSERT`, `UPDATE`, and reset behavior only when
  `user_id = auth.uid()`;
- prevent a client from changing `user_id` or another user's row;
- use the existing authenticated session/RBAC resolver in every Server Action
  or route handler;
- keep the database policy as the final defense if application code is bypassed.

The table contains presentation settings only. It must not become a shortcut
for reading inventory records or storing capability decisions. Configuration
save/reset actions should be attributable to the authenticated user and use
the existing audit approach if the owning spec requires configuration-change
events.

### 4.3 Save contract

Implement typed server-side commands, preferably in the dashboard feature's
query/action layer:

- `getDashboardConfiguration()` — returns saved or canonical default data;
- `saveDashboardConfiguration(input, expectedUpdatedAt)` — validates,
  authorizes, normalizes, atomically persists, and revalidates `/`;
- `resetDashboardConfiguration(expectedUpdatedAt)` — confirms authorization,
  writes the default configuration, and revalidates `/`.

Use an optimistic concurrency token (`updated_at` or revision) so two browser
tabs cannot silently overwrite one another. A conflict preserves the local
draft and asks the user to reload the current configuration before saving.

## 5. Validation and layout rules

The shared schema must validate before a request leaves the browser and again
on the server. It should enforce:

- title and description length limits, trimmed plain text, and no HTML;
- a bounded widget count;
- only registered widget keys and supported settings;
- only allowed visualization types for the selected widget;
- valid date ranges with an explicit maximum range;
- authorized location/Organization/Inventory Model filters;
- bounded record counts and enumerated sort choices;
- valid numeric grid coordinates and dimensions;
- minimum/maximum widget sizes from the registry;
- no overlapping widgets at each responsive breakpoint;
- no negative coordinates or off-grid placement;
- safe internal shortcut destinations only.

The editor should normalize the layout after drag/resize, reject impossible
states before save, and provide keyboard alternatives for every pointer-only
operation. If the chosen grid library does not provide usable keyboard and
touch behavior, add explicit move/resize controls rather than accepting an
inaccessible editor.

## 6. UI implementation approach

### 6.1 Grid technology decision gate

The current dependency set has no grid-layout library. Evaluate
`react-grid-layout` in a small proof of fit against Next.js 15, React 19,
server rendering boundaries, touch input, keyboard access, resize constraints,
bundle size, and the existing Tailwind/design tokens.

Recommended approach: keep the editor as a client component loaded only in
Edit Mode, with the server-rendered view mode and data loaders unchanged. Use
`react-grid-layout` only if the proof passes the accessibility and React 19
checks. Otherwise implement a narrow internal grid adapter rather than
introducing an incompatible dependency. No dependency is added before this
decision is recorded in the owning design spec.

### 6.2 Component boundaries

Proposed reusable boundaries, subject to the approved feature design:

- `DashboardView` — effective configuration and view-mode rendering;
- `DashboardEditShell` — draft state, dirty tracking, leave guard, save/cancel/reset;
- `DashboardGrid` — responsive placement, collision prevention, keyboard fallback;
- `WidgetLibraryDialog` — allowlisted, capability-filtered widget selection;
- `WidgetFrame` — title, menu, resize affordance, loading/error/empty state;
- `WidgetSettingsPanel` — discriminated settings UI per widget key;
- `widget-registry` — definitions, defaults, access requirements, loaders;
- `dashboard-config-schema` — shared validation and normalization.

Reuse existing cards, icons, charts, loading states, and typography. Do not
copy a second KPI or chart implementation into the dashboard feature.

### 6.3 Responsive behavior

- Desktop/office: the configurable grid is the primary editor surface.
- Tablet: reduce columns and preserve minimum readable widget widths.
- Mobile: render a single-column, collision-free stack; retain view mode for
  all authorized users, but do not force a dense drag editor onto floor users.
- Floor sessions: keep the existing floor summary and touch-target rules;
  customization is hidden unless a separately approved floor-editor contract
  exists.

All feedback follows `error-message-writing-guide.md` and
`ui-ux-edge-case-state-matrix.md`: loading says what is being checked, empty
states name the active filter/date context, and unavailable widgets explain
the next safe action without exposing internal errors or capability codes.

## 7. Phased delivery plan

### Phase 0 — Decisions and discovery gate

1. Confirm that `/` is the requested target and `/reports` remains separate.
2. Confirm the initial role matrix for `dashboard.customize` and whether any
   floor or Organization Portal user may edit.
3. Audit every proposed widget against an authoritative query, capability,
   scope, empty state, unavailable state, and destination link.
4. Decide whether the widget configuration table is owned by the new dashboard
   feature or by `21-user-profile-and-settings`; do not reuse `system_settings`.
5. Complete the grid-library proof of fit and record the dependency decision.
6. Amend the owning `requirements.md`, `design.md`, and `tasks.md` documents in
   dependency order. Obtain both required sign-offs before implementation.

**Exit gate:** no widget, role, route, calculation, or migration is still
ambiguous; all three owning feature documents are `Status: Approved`.

### Phase 1 — Schema, RLS, and typed contracts

1. Add the approved sequential migration for `dashboard_configurations`.
2. Add Drizzle schema/types and RLS integration tests against real Postgres.
3. Add Zod configuration schemas, registry types, defaults, normalization, and
   layout collision validation.
4. Add server query/action tests for create, read, update, reset, conflict,
   malformed payload, unauthorized user, and cross-user access.

**Exit gate:** migration verifier and RBAC/RLS review pass; no client can read
or mutate another user's configuration.

### Phase 2 — Read-only configurable rendering

1. Extract the existing dashboard content into registry-backed widget frames.
2. Preserve the current default ordering and all existing capability gates.
3. Add per-widget Suspense/loading, truthful empty, unavailable, and retry
   states.
4. Verify that `/dashboard` still resolves to `/` and no financial data leaks
   into the operational root dashboard.

**Exit gate:** the default dashboard is visually and behaviorally equivalent
to the approved current dashboard, with live data only.

### Phase 3 — Edit mode and widget library

1. Add the office-only Edit Dashboard entry point.
2. Implement add, remove, duplicate, title editing, settings, drag, resize,
   and the responsive grid constraints.
3. Add the widget library dialog with capability filtering and no unauthorized
   widget metadata leakage.
4. Add keyboard move/resize/remove/duplicate alternatives and focus management.
5. Add dirty-state tracking, unsaved-leave warning, cancel, and confirmed reset.

**Exit gate:** all edit operations are local until save, impossible layouts are
blocked, and the editor remains usable at desktop, tablet, and narrow mobile
widths.

### Phase 4 — Persistence and cross-device behavior

1. Wire save/reset to the server commands with optimistic concurrency.
2. Revalidate the root route after confirmed persistence.
3. Verify persistence across refresh, logout/login, and a second browser/device.
4. Keep dashboard customization online-only; do not place save/reset in the
   Tier 1 offline queue. View mode may show the existing offline/unavailable
   state but must not claim a server save.

**Exit gate:** a user sees only their own saved layout on every authorized
session, and reset returns to the versioned default.

### Phase 5 — Verification, documentation, and release

1. Run focused unit/component tests for schemas, registry access, layout
   normalization, widget settings, dirty state, and state rendering.
2. Run real-Postgres migration/RLS tests, including cross-user and revoked-
   capability cases.
3. Run Playwright flows for view/edit, add/remove/duplicate, drag/resize,
   settings, save/cancel/reset, leave warning, reload, and cross-device
   persistence.
4. Run role matrix checks for Administrator, Supervisor, warehouse staff, and
   Organization Portal users, including financial capability redaction.
5. Validate 375px, 430px, 768px, and 1280px layouts; run axe-core checks.
6. Run lint, typecheck, the applicable Vitest suites, production build, and
   `git diff --check`.
7. Document migration number, dependency decision, widget source matrix,
   authorization rules, known limitations, and rollback/reset behavior.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| `/` and `/reports` become conflated | Keep separate route contracts; no financial widget enters `/` without an approved amendment. |
| Widget configuration becomes a data-access bypass | Server registry, per-widget capability checks, scoped queries, RLS, and rejection of unknown keys. |
| Unsupported metric is presented as real | Require a source/query owner for every widget; use unavailable rather than zero or mock data. |
| Grid library conflicts with React 19 or mobile input | Proof of fit before dependency adoption; keyboard controls and mobile single-column fallback are release gates. |
| N+1 queries or pool pressure | Batch loaders, bounded limits, request-local memoization, and performance tests with seeded data. |
| Role revocation leaves protected widgets visible | Re-resolve capabilities on each server request; render revoked saved widgets as unavailable and offer removal. |
| Two tabs overwrite each other | Revision/updated-at optimistic concurrency and an explicit conflict state. |
| Floor workflow is slowed by office customization | Keep editing office-only and preserve floor/scan-loop shell behavior. |
| Personal preferences are accidentally made global | Do not use `system_settings`, `localStorage`, or a shared default row for user-specific layout. |

## 9. Definition of complete

The feature is complete only when the approved default dashboard still honors
the existing `/` and `/reports` contracts; every shipped widget has a verified
live source and capability rule; personal configurations persist across
sessions and devices without cross-user access; edit mode validates and saves
collision-free responsive layouts; reset/cancel/leave-warning behavior is
covered; unavailable and empty states are truthful; and all required lint,
typecheck, test, RLS, accessibility, and production-build checks pass.

