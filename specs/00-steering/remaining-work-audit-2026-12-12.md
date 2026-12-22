# Remaining work audit — 2026-12-12

Consolidates what every subsession running in parallel today reported as not done,
not fixed, or needing a decision. Source: each session's own report and hand-over
notes in the shared notes folder, read directly — nothing here is inferred.

`v1` is pushed at `e98aadc9`. Suite green: 270 files, 3581 tests, 0 failures.
Typecheck clean.

The first seven sections are the baseline snapshot that this audit consolidated.
Follow-up implementation and verification entries in §§8–21 supersede the
corresponding stale findings where they explicitly say an item landed; open
decisions and environment-blocked checks remain open until separately resolved.

## 1. What landed today

| Branch | What | State |
|---|---|---|
| BoardUI slices 0–4, 6, 7 | Tailwind v4, sidebar/shell, dropdown/select, table+pagination, headings, buttons/inputs | Merged, verified |
| Settings-audit package | Sign-offs recorded for `01`/`02`/`04` amendments (Lauren, Andj, 2026-12-12) | Merged — **docs only, nothing implemented** |
| Import pipeline A8–A10 | CIPL import widening, dead DRA path removed | Merged, db-verified on real Postgres |
| Date/time sweep (client + server halves) | `toLocale*`/`formatDate` correctness pass | Merged |
| BoardUI slice 10 (breadcrumbs) | Touch-target fix, first tests | Merged — **typecheck clean, new tests pass, full suite/lint/build not re-run post-commit, auditor not re-run** |
| BoardUI slice 9 (toast/tooltip) | Shared toast, tooltip restyle, z-index ladder | Merged — **same caveat as slice 10** |
| BoardUI slices 11, 12, 13, 14 | States / form controls / surfaces / pickers | **Not merged.** 11 produced findings only (see §3); 12–14 were interrupted during their initial survey, nothing built |

## 2. Verification gaps on what's merged

- Slices 9 and 10 were stopped mid-task by the user. I re-ran `tsc --noEmit` and each
  slice's own new tests before merging (both clean), then ran the full suite on the
  merged tree (green). I did **not** re-run `npm run lint`, `npx next build`, or hand
  the result to `design-system-auditor` — those still need a pass.
- **No slice has been checked in a real browser**, at any point since slice 0. Every
  "done" report above is from tests, typecheck, lint, build and static audit — never
  from a rendered page. Still blocked on Supabase credentials in `.env.local`.
- Import pipeline `0094`: verified against `local-stub.sql`, a stand-in. Storage
  enforces `allowed_mime_types` in its API, not a DB constraint, so **one real `.xls`
  upload against a live Supabase project is still owed** before the fix can be
  called proven end-to-end.

## 3. BoardUI slices still to do

- **Slice 11 (states)** — re-cut floor-first, nothing built. Live finding:
  `components/floor/OnlineOnlySubmitButton.tsx` explains why a Tier 2 action is
  blocked offline through a `title=` tooltip, which a handheld cannot show — a
  warehouseman who drops offline mid-scan sees a dead button and no explanation,
  live today on `receiving/[wrrId]/receive` and `pick-lists/[pickListId]/dispatch`.
  Also: floor is 4 declared routes (`lib/shell/registry.ts`) plus 5 `shared` routes,
  none of the 4 has a `loading.tsx`/`error.tsx`/`not-found.tsx`;
  `/pick-lists/[pickListId]/pick` renders an empty `<tbody>` with no message when
  there are no items, its primary action is 48px against the 64px floor rule, and
  its table body is 14px text. `LoadingSpinner` has zero call sites left (safe to
  delete). `--text-label-xs` is used but never declared in `@theme` — floor
  legibility risk, not just housekeeping, since it's on every stat label and table
  header on the pick page.
- **Slice 12 (form controls)** — interrupted during its initial consumer survey.
  Checkbox, Radio, Switch, Textarea and the Number/Time field question are all
  still open.
- **Slice 13 (surfaces: card/badge/modal/tabs)** — interrupted before the survey
  started. Also still needs an answer on which dialog primitive `Modal.tsx`
  currently uses (Radix or React Aria), since decision C3 chose React Aria but an
  earlier approved decision (WP9 U1) had chosen Radix.
- **Slice 14 (pickers/search)** — interrupted before the survey started. Needs the
  keyboard/touch-target comparison between our date picker and BoardUI's before any
  swap, and must not reintroduce `toISOString().split("T")[0]` (see §5).
- **Slice 5 (settings restyle)** — not started; now unblocked since 3/4/7 are merged.
- **Slice 8 (retire old `components/ui`)** — not started; must be last, after every
  caller is migrated. Already queued for it: fold `components/ui/pagination.tsx`
  (1 consumer) into `TablePagination` (7+ consumers); add `bui-table` class to any
  table that renders its own `<table>` rather than going through `DataTable`.
- **Slice 15 (auth/profile)** — not started.

## 4. Cross-cutting defects found but not fixed (need an owner)

- **`@sentry/nextjs` critical advisory** (GHSA-mchm-gjx6-7h55, middleware bypass),
  fix is a non-major bump to 10.78.0. Raised by slices 3, 4, 6 and 7 independently.
  Also moderate/high advisories in `brace-expansion`, `drizzle-kit`, `exceljs`,
  `vitest` — none introduced by any BoardUI slice.
- **`--text-label-xs`** used 133 times across 35 files, never declared in `@theme`
  (only `--text-label: 14px` exists). On Tailwind v4 those nodes silently inherit
  the parent's size. Slice 11 raised its priority to a floor-safety item and
  recommends declaring it at 14px office / 16px floor — needs an owner's call since
  it touches a shared `@theme` block.
- **Floor sizing violations**, found by slices 6, 7 and 11, none fixed (explicitly
  left for a sizing pass, not a typography or state one):
  - `FloorLanding.tsx:293` primary CTA is `h-14` (56px) against §8.3's 64px.
  - `QuickJumpScanner.tsx` controls are `h-11` (44px, office target) on a floor surface.
  - `/pick-lists/[pickListId]/pick` primary action 48px, secondaries 44px, body text 14px.
  - `--radius-lg` and `--radius-xl` are both 12px, so §9's 16px/24px floor button
    shapes are unreachable.
  - Primary buttons are not pill-shaped (§9/§11 want `radius-full`; code uses
    `rounded-md/lg/xl`) — restyles every button in the app, a main-thread call.
  - `floor-primary` is not full-width by default (§11 wants it full-width); flipping
    the default would move every existing floor layout.
- **Design-plan vs. shipped tokens, both not reconciled**:
  - `--text-headline-xl` 44px vs §7's 40px; `--text-headline-lg` 24px vs §7's 32px
    (so `headline-lg` and `headline-md` render identically).
  - `ui-ux-design-plan.md` §6 still lists Primary Hover `#1E3A8A`, Error `#EF4444`,
    Text Secondary `#64748B`, Border `#E2E8F0`; `globals.css` ships `#08248a`,
    `#d40007`, `#5a6787`, `#dde4f7`. The §6 table needs amending to match.
  - §11 describes the active nav row as a full-radius pill at 10% brand blue;
    the adopted BoardUI row is 10px radius at 8% with hover/press fill. §11
    pre-dates the BoardUI amendment.
  - `--color-heading` is brand navy `#071A63`; §6 says headings use Text Primary
    or Text Secondary, never a brand colour. Pre-existing, applied app-wide.
  - `--color-error`, `--color-brand-red` and `--color-status-held` are the same
    red, so a CTA red and a state red can't be told apart by token name. §11 names
    a distinct destructive red not in `@theme` at all.
- **`z-110` vs `z-1000`** — now partly addressed: slice 9 named a ladder
  (`--z-shell` 40 / `--z-modal` 100 / `--z-menu` 110 / `--z-tooltip` 120 /
  `--z-toast` 130) and fixed `ColumnFilter.tsx:154`. Slice 13's modal layer still
  needs to pick its place on that ladder rather than a fourth ad-hoc number.
- **`variant="link"` renders `h-auto`**, below the 44px office target — a text link
  wearing a button's variant name.
- **BoardUI component licence text still unrecorded** (decision C4) — free tier
  only until it is. Registry publishes no version field at all; every copied file
  records a fetch date instead, which slice 4 suggests making a project convention.
- **`app/__tests__/design-tokens.test.ts`** fails in a *fresh* worktree until
  `npm install` runs there (Tailwind v4 deps aren't carried by the parent checkout's
  `node_modules` resolution the way most packages are) — now a known gotcha for new
  worktrees, not a code defect.

## 5. Outside BoardUI

- **`lib/withdrawal/allocation.ts:147`** — `fifoFefoRankKey` groups by
  `rankDate.toISOString().slice(0, 10)`. Correct for `expiryDate` (a `date` handed
  over as UTC midnight). Wrong for `receivedAt` (a true instant): two lots received
  either side of Manila midnight can land in the wrong FIFO rank group. Found by the
  date/time sweep, **not fixed** — changing it changes FEFO semantics, which is a
  spec decision, not a display correction.
- **Settings-audit package is approved, nothing implemented.** Still owed, in two
  independent chains: (a) `01` — audit-log classification columns, trigger,
  backfill, rewritten read path, server-side filtering; (b) `02`/`04` — seed
  `settings.manage`/`settings.security_manage`, switch `system_settings` RLS
  policies, then the `branding-assets` bucket (public read, authenticated write)
  and its upload action, which needs `settings.manage` seeded first. The two chains
  only converge on migration numbering.
- **The swallowed `.catch(() => {})` on audit writes stays open by design** — see
  `team/actions.ts:725`, `security/actions.ts:320` and `:368`, and the pattern this
  session's own fix at `team/actions.ts` sits next to. Deciding whether a failed
  audit write should fail a credential reset the auth provider already accepted is
  a failure-behaviour decision, not a bug fix, and it applies to every call site
  sharing the pattern at once.
- **Migration `004901_*.sql`** uses a 6-digit prefix where every other migration
  uses 4 — a latent numbering hazard, not yet corrected.
- **`boardui-component-mapping.md`** is still headed "Draft. Not approved," even
  though two of its five listed blockers (Tailwind v4, React Aria vs Radix) are
  now resolved by shipped slices. Needs a status pass so it stops contradicting
  the amendment it sits under.

## 6. Decisions waiting on a human (not an agent's to make)

1. `@sentry/nextjs` bump to 10.78.0 — non-major, closes a critical advisory.
2. `--text-label-xs` size, and whether it differs office vs. floor.
3. Whether to delete `LoadingSpinner` now (zero callers) or leave it for slice 8.
4. Whether correcting floor sizing (48px primary action, 14px body text on the
   pick page, 56px vs 64px CTA elsewhere) belongs inside slice 11 or its own pass.
5. `ui-ux-design-plan.md` §6/§7/§9/§11 vs. shipped tokens — amend the plan or the
   tokens, color-by-color and size-by-size, per the list in §4 above.
6. Fold `components/ui/pagination.tsx` into `TablePagination` — timing only
   (slice 8, or sooner).
7. `components/global/PageBreadcrumb.tsx` on the four floor routes that carry it
   today — remove per "office only," or replace with another back-affordance
   first. `receiving/[wrr_id]` has no other back control in its header.
8. Whether a floor surface gets any toast at all (slice 9's recommendation: no —
   floor keeps the scan flash plus inline state).
9. The swallowed `.catch(() => {})` audit-write failure behaviour (§5).
10. `fifoFefoRankKey`'s UTC-day grouping of `receivedAt` (§5) — a FEFO semantics
    change, needs a spec amendment if it's to change at all.

Status update — 2026-12-12: decision items 1 (`@sentry/nextjs`), 2
(`text-label-xs`), 4 (targeted floor sizing), and 7 (floor breadcrumbs) were
resolved by the follow-up entries in §§11–17 and are no longer blockers. Item
3 (`LoadingSpinner` retirement), item 5 (design-plan/token reconciliation),
item 6 (pagination consolidation), item 8 (floor toast policy), item 9
(audit-write failure behavior), and item 10 (FEFO received-at semantics)
remain open because they require an explicit owner/spec decision.

## 7. Recommended next steps

1. Resume slices 12–14 from a clean survey (they never got past the first read).
2. Finish slice 11 along the floor-first order it already re-cut: offline inline
   state → floor route boundaries → the pick page's silent empty → `UnavailableState`
   → `DataTable` → office.
3. Get the §6 decisions in front of Lauren/Andj in one batch — most are quick
   recommend-and-confirm calls, like the settings-audit package's four.
4. Get Supabase credentials into a browser-check environment. Every slice's "done"
   claim rests on tests and static audit only; nothing has been seen rendered.

## 8. Approved settings-audit implementation pass — 2026-12-12

The Lauren/Andj approval recorded in `settings-page-audit-2026-12-11.md` §5.6
was implemented in the checked-out `v1` branch.

- `0095_settings_capabilities_and_policies.sql` seeds `settings.read`,
  `settings.manage`, and `settings.security_manage`, preserves existing
  `users.read` settings access for current roles, and replaces the shared
  `system_settings` write policy with key-scoped policies.
- `0096_audit_log_classification.sql` adds write-time module/severity enums,
  the action catalog, classification trigger, loud row-count-checked backfill,
  and the module/severity/trigram indexes. The Security ledger reads stored
  classification and applies module, severity, and search filters server-side.
- `0097_branding_assets_storage.sql` creates the public-read,
  `settings.manage`-write-only `branding-assets` bucket. General Settings now
  uploads PNG/JPEG logos to that bucket, stores the object path, removes the
  replaced object after a successful settings save, and keeps legacy data-URL
  logos working in document generation.
- Settings route reads use `settings.read`; general writes and security writes
  use their separate manage capabilities, and read-only callers see disabled
  settings controls rather than an editable save path.
- Typed audit classification coverage and the document-logo regression tests
  pass in focused Vitest runs; changed files pass ESLint with no errors.

Still open before this package can be called verified: real-Postgres migration
and RLS review, a live Supabase Storage upload/read/delete check, full
typecheck after installing the missing BoardUI dependencies, production build,
and rendered-browser verification. The remaining BoardUI slices, FEFO
semantics decision, audit-write failure policy, and other items in §3–§6 were
not silently treated as part of this approved settings package.

## 9. BoardUI slice 11 floor-state pass — 2026-12-12

The next approved, decision-free portion of slice 11 was implemented after the
settings package was preserved in commit `1721814e`.

- `OnlineOnlySubmitButton` now renders the offline explanation inline and links
  it to the disabled control with `aria-describedby`; the handheld no longer
  depends on a hover/title tooltip to explain an unavailable action.
- The four declared floor routes (`receiving/[wrrId]`, its `receive` child,
  `pick-lists/[pickListId]/pick`, and `dispatch`) now have route-local loading,
  error, and not-found boundaries. Loading uses skeletons, and error/not-found
  states provide a recovery action and dashboard escape.
- The pick-list approval route now renders an explicit empty state when no
  committed lines are returned and disables approval until lines exist.
- The shared `EmptyState` floor variant now uses the same light warehouse
  surface tokens as the floor routes, keeping its copy readable.

Focused slice tests pass: 3 files, 11 tests. The remaining slice-11 work
(unavailable/data-table audit, the floor sizing fixes, and the `text-label-xs`
decision) remains separate and was not inferred from this pass.

## 10. Data-table state contract — 2026-12-12

The shared `DataTable` now distinguishes three terminal read states in both its
desktop table and mobile stacked-card renderings:

- `no-data` uses the caller's truthful empty message.
- `no-match` explains that current filters/search exclude the visible rows and
  gives the user a clear-filter direction.
- `unavailable` is opt-in for a failed authoritative read and uses an alert
  role plus caller-provided unavailable copy, so a provider failure cannot look
  like an empty warehouse.

The focused `DataTable` suite passes 8 tests. Floor sizing and typography
decisions remain intentionally separate.

## 11. Sentry advisory and build verification — 2026-12-12

The recorded non-major `@sentry/nextjs` advisory item was applied at the
user's direction: `package.json` now pins `10.78.0`, with both lockfiles
regenerated and a frozen pnpm install completed. The route-level client error
boundary directive found during that verification was also corrected.

Current verification after dependency installation:

- TypeScript: clean.
- Non-integration Vitest: 273 files, 3,593 tests passed.
- ESLint: 0 errors, 145 existing warnings.
- Production build: passed. Existing warnings remain for Supabase's Edge
  Runtime `process.version` usage and the CSS optimizer's `print:hidden`
  pseudo-class interpretation.

## 12. Floor label token resolution — 2026-12-12

The previously undeclared `text-label-xs` token is now defined at 14px with a
20px line height for office use. Floor roots use the documented legibility
override of 16px with a 24px line height. The dashboard landing surface,
receiving loop, pick approval, and dispatch roots now mark their floor surface
so the override is applied by the shared stylesheet.

Focused token and floor tests pass: 3 files, 43 tests. The remaining floor
body-text and touch-target findings are separate from this token declaration
and remain open pending the sizing-pass decision.

## 13. Targeted floor sizing pass — 2026-12-12

The explicit floor sizing findings that belong to the already-marked floor
surfaces were corrected:

- The dashboard landing `View All Open Work` CTA is now a 64px primary action
  at every breakpoint, with the floor body text step.
- Pick approval's review/replacement/delete controls are at least 56px, its
  approval CTA is at least 64px, and its status/table copy uses the 16px floor
  body step.

`QuickJumpScanner` was not changed in this pass because its current consumer is
the shared/office `/receiving` queue; its 44px office controls are not a floor
surface. Global radius/pill and full-width-primary changes remain separate
decisions.

The targeted FloorLanding and pick-page suites pass 11 tests.

## 14. Office-only breadcrumb cleanup on floor routes — 2026-12-12

The three routes that are explicitly floor surfaces no longer render the
office `PageBreadcrumb` component. They now provide direct, 56px back actions
with floor-sized copy and an explicit accessible label:

- receiving reconciliation returns to the WRR;
- pick approval returns to Pick Lists; and
- dispatch returns to Outgoing, including its permission-denied state.

The WRR detail route keeps its breadcrumb because its page contract is still
Office and its header has no equivalent floor back action. That route/shell
surface mismatch remains a separate audit item and was not silently changed.

Focused receiving, pick approval, and dispatch suites pass 28 tests.

## 15. Floor readability and dispatch checklist sizing — 2026-12-12

The remaining undersized copy on the floor landing dashboard and dispatch
checklist was raised to the floor minimum: visible floor copy now uses the
16px body or floor label step, checklist toggles and shortage controls are at
least 56px, and the dispatch recovery checkbox/link use floor-sized targets.
The checklist no longer relies on 12px/14px metadata classes for operational
instructions.

Focused FloorLanding and dispatch suites pass 13 tests. TypeScript passes and
scoped ESLint reports zero errors; the previously unused `ShieldCheck` and
`CheckCircle2` imports in FloorLanding were removed during this pass.

## 16. Receiving floor readability and opaque action surface — 2026-12-12

The receiving reconciliation flow and its putaway controls now follow the
floor contract for this pass:

- receiving and putaway helper copy uses the 16px body or floor-label step;
- location suggestions, camera open/close, shortage finalization, and putaway
  acknowledgement/add-location controls use at least 56px targets; and
- the sticky carton-placement action surface is opaque and no longer uses
  `backdrop-blur`.

This pass leaves the existing receiving state machine and server actions
unchanged. Focused receive-page and putaway suites pass 21 tests.

## 17. Floor bottom-tab label readability — 2026-12-12

The persistent floor bottom tab bar and its `More` control now use the shared
`text-label-xs` floor override instead of hard-coded 11px labels. The existing
mobile label overrides keep the wording compact, while the 56px navigation
targets and office sidebar typography remain unchanged.

Focused ShellNavigation suites pass 57 tests.

## 18. Floor skeleton contrast — 2026-12-12

The shared `Skeleton`, `SkeletonCard`, and `SkeletonTable` primitives now use
visible light-surface tokens for floor loading states instead of white
translucency (`bg-white/10` and `border-white/20`). Office skeleton colors and
the route-level skeleton structure remain unchanged.

Focused skeleton and floor-boundary suites pass 8 tests.

## 19. Authenticated root loading skeleton — 2026-12-12

The authenticated route-group fallback no longer presents a spinner-only
loading state. It now renders a layout-shaped office skeleton with
`aria-busy="true"` and a concise screen-reader status. If loading exceeds ten
seconds, the fallback presents a truthful connection/retry message and a
44px office recovery control.

Focused loading-state tests pass 2 tests.

## 20. Shell transient-state skeletons — 2026-12-12

`ShellStateView` now pairs transient session, route, retry, navigation,
connectivity-check, synchronization, and pending sign-out states with a
visible skeleton and `aria-busy="true"`. The canonical state message remains
available to assistive technology. Terminal error, forbidden, not-found,
offline, timeout, and empty-access states remain explicit messages with their
existing recovery structure and do not show loading UI.

Focused ShellStateView tests pass 42 tests.

## 21. Shared button pending state — 2026-12-12

`Button.isLoading` no longer renders the legacy spinner. It preserves the
button's dimensions and loading copy, disables interaction, exposes
`aria-busy="true"`, and shows an inline skeleton pulse. The standalone
`LoadingSpinner` component remains available pending the separate slice-8
retirement decision; this pass removes its Button dependency only.

Focused Button tests pass 5 tests.

## 22. Track A inventory-plan reconciliation — 2026-12-12

The older Track A plan and Milestone 2 punch list still described the Pick
Lists index and Stock View expansion/export as missing. They are present on
`v1`: the Pick Lists route is capability-gated and renders responsive queue
layouts; Stock View groups item → lot → location details; and the protected
Excel export route emits the documented columns.

Focused Pick Lists route, inventory-page, and Stock View export suites pass 7
tests. The stale planning statements were corrected in the Track A plan,
`ui-implementation-plan.md`, and `multi-agent-work-division.md`. Receiving
visual polish/floor validation and broader QA remain separate work.

## 23. Receiving queue readability and target pass — 2026-12-12

The shared Receiving queue now uses the declared label/body tokens for its
section tabs, operational metadata, empty/pagination copy, and recovery
action. Queue actions and pagination controls use at least the 44px office
target; no receiving data flow, permission gate, or server action changed.
Unused local helpers/imports from the prior queue composition were removed,
leaving the page warning-free under scoped ESLint.

Focused Receiving suites pass 23 tests; TypeScript, scoped ESLint, and the
production build pass. The build retains the existing CSS optimizer warning
for `print:hidden`. Live 375px/430px browser validation remains pending
because no connected browser was available in this session.

## 24. Responsive card and dashboard layout pass — 2026-12-12

Dashboard cards no longer assume that `lg` viewport width means the content
area is wide enough for a four-column layout. Dense KPI/chart/customizable
dashboard layouts now stay stacked until `2xl`, dashboard header controls wrap
below the title when space is constrained, and card content uses explicit
`min-w-0`/wrapping rules for long labels and values. The shared `Card`
primitive now propagates the same minimum-width protection to its header and
content regions.

Focused dashboard/card tests pass 29 tests; scoped ESLint, TypeScript, and the
production build pass. The existing `print:hidden` CSS optimizer warning
remains.

## 25. Reports and analytics card resilience — 2026-12-12

The Reports KPI surface and reusable analytics KPI cards now follow the same
responsive contract: dense four-column KPI layouts wait until `2xl`, narrower
layouts stack or use two columns, and card labels/values are allowed to wrap
inside `min-w-0` containers. The Reports header title and action toolbar also
wrap at constrained widths.

Focused dashboard, reports, and shared-card suites pass 36 tests; scoped ESLint
is clean.
