# Design System Proposal — 2026-12-03

**Status:** Approved for the receiving, Master Inventory pallet, pick-list, dispatch, WRR, CIPL, and DRA surfaces
**Approval:** Product Owner, explicit direction in conversation, 2026-12-18. The workflow surfaces named above are authorized for implementation under this proposal. This is not a blanket authorization to redesign unrelated areas.
**Scope:** UI presentation and interaction only. Approved feature contracts continue to govern business behavior, permissions, and data.

The detailed data table/grid architecture, responsive rules, tokens, accessibility model, and source coverage register are in the companion [Data Table and Responsive Grid Proposal](data-table-design-proposal-2026-12-03.md).

The later [Brand Alignment Audit](brand-alignment-audit-2026-12-03.md) supersedes this proposal's original palette/font choice: keep the supplied official logo and PDF palette (`#071A63`, `#0A2FAE`, `#08248A`, `#D40007` plus supporting swatches), and use Inter for UI text. It retains the mobile-first, accessibility, surface, motion, skeleton, and workflow recommendations below.

## 1. Principles to preserve

- Keep warehouse work mobile-first, floor-priority, scan-ready, and pessimistic for physical commitments.
- Make one next action clear during an active operational flow.
- Keep floor surfaces opaque and readable in warehouse lighting; no hover-only behavior.
- Treat every visible loading state as a skeleton matching the content about to appear. Keep assistive status announcements, preserve scanner readiness, and show success only after server confirmation.
- Use approved feature contracts and canonical user-facing state copy. This proposal does not change data, permissions, APIs, or workflow rules.

## 2. Proposed source of truth

Preserve the approved workflow, mobile-first, accessibility, and interaction rules in `specs/00-steering/ui-ux-design-plan.md`. Per the user's later direction, use the company logo and color swatches from the supplied brand PDF as the brand identity baseline. This approval applies to the listed workflow surfaces; it does not authorize a site-wide token/font migration in this implementation. Keep required domain terminology and workflow contracts from approved feature specs; this proposal governs presentation on the listed surfaces. The superseded `design-system/dyna-serv-wims/MASTER.md` remains historical and is not a source for new UI.

### Proposed color tokens

| Token | Value | Use |
|---|---:|---|
| Brand navy | `#071A63` | Strong branded surface / shell accent |
| Primary blue | `#0A2FAE` | Primary action, links, active controls |
| Deep blue | `#08248A` | Pressed/active primary control |
| Brand red | `#D40007` | Brand/destructive accent; not the sole status signal |
| Soft blue | `#8CA0E0` / `#B9C6F5` | Supporting fills/icons; not small text on light surfaces |
| Background | `#F3F6FE` | Application canvas |
| Surface | `#FFFFFF` | Cards, tables, dialogs, navigation |
| Text primary | `#33414F` | Headings, body, key values |
| Text secondary | `#5A6787` | Supporting text; verify all actual pairings |
| Border | `#DDE4F7` | Dividers and control boundaries |
| Success | `#10B981` | Confirmed success |
| Warning | `#F59E0B` | Caution and pending attention |
| Error | `#D40007` | Failure and destructive state, paired with label/icon |

Use neutral ink/slate for long-form headings, labels, and body copy. Semantic status must also have a text/icon label. Verify normal text at 4.5:1 minimum and time-critical floor copy at 7:1 against the actual rendered surface. White on official blue `#0A2FAE` is 10.34:1, suitable for floor primary actions. White on official red `#D40007` is 5.52:1, so red is not proposed as the floor primary CTA under the 7:1 target.

### Proposed typography

| Role | Family | Weight | Size / line height |
|---|---|---:|---:|
| Heading | Inter | 700 / 600 | Existing approved heading scale |
| Body | Inter | 400 | Existing approved body scale |
| Label/control | Inter | 600 / 700 | Existing approved label scale |
| Codes/barcodes (when useful) | JetBrains Mono | 400 / 600 | Identifiers only; ordinary quantities use tabular Inter numerals |

Floor screens must not use text smaller than 16px. Inter + JetBrains Mono matches the latest recorded typography direction and root font imports. Align Tailwind and CSS aliases to those actual loaded files/weights; remove fallbacks to unavailable Etna Sans Serif and Glacial Indifference. Use tabular numerals for quantities, prices, percentages, and totals.

## 3. Proposed layout, sizing, and responsive rules

- Use the steering plan breakpoints: base 0–639px, `sm` 640px+, `md` 768px+, `lg` 1024px+, `xl` 1280px+.
- Operational routes must work at 375px and 430px portrait. Tablet and desktop remain supported; office density can increase from `md`/`lg` without hiding actions on touch devices.
- Floor body text: minimum 16px; default control target: at least 56px; primary action: at least 64px high and full width when the flow calls for a single next action.
- Office controls: at least 44px target. Increase pagination, icon buttons, close buttons, and row action affordances to match their context.
- Reserve safe-area spacing for bottom navigation and sticky CTAs. Sticky actions must not obscure content or scanner-ready controls.
- Floor screens use solid opaque surfaces, no backdrop blur, and pressed states that work without hover.
- Preserve the existing floating pill/sidebar shell direction only where it remains consistent with the current approved UI plan; do not allow shell styling to reduce content width or touch target sizes.

### Responsive shell proposal

| Viewport/context | Navigation | Content behavior |
|---|---|---|
| Handheld floor | Existing floor bottom navigation when not in active scan loop; hide during active scan loops | Single column, large identity/progress, fixed safe-area primary action |
| Tablet/touch | Touch navigation and controls remain full size | Two-column only for paired, independently scannable information |
| Office desktop | Sidebar and header with capability-filtered navigation | Tables, filters, drill-in panels; preserve keyboard access and visible focus |
| Organization portal | Portal-specific navigation and clear organization context | Never expose cross-organization switching or ambiguous shared data |

The proposal does not introduce a new sidebar collapse behavior or remove the user's already approved draggable mobile navigation behavior.

## 4. Shared component architecture

Prefer a small shared primitive system in the current `components/ui` and `components/global` structure. Avoid parallel page-specific versions where one semantic primitive can cover the use case.

| Component family | Shared anatomy and required behavior |
|---|---|
| Button | Primary/secondary/quiet/destructive variants; context-sized targets; stable pending dimensions; visible focus/pressed state; pending visuals use skeleton UI, not spinner-only feedback |
| Field | Label, required/optional hint, control, help, inline error; programmatic label and error association; 56px floor / 44px office targets |
| Status badge/alert | Icon + plain-language label + semantic color; use canonical state copy and recovery action where needed |
| Card/list/table | Shared spacing, borders, empty/error/loading states; mobile cards for floor workflows; table density restricted to office views |
| Skeleton | Surface-aware tokens, content-shaped variants for page/card/table/form/chart/document/result; decorative shapes hidden from AT; region `aria-busy` and one status announcement; `motion-safe` animation and stable reduced-motion appearance |
| Dialog | Accessible name/description, initial focus, contained tab sequence, Escape behavior per operation, focus restoration, scroll containment, responsive sizing, 44px office / 56px floor close/action targets |
| Pagination | Consistent controls and keyboard states; office target >=44px, floor >=56px; responsive wrap and meaningful disabled labels |
| Search/filter | One field anatomy, clear control, keyboard behavior, searching skeleton region, no-results and failure recovery |
| Navigation | Capability-filtered links, active state not color-only, touch and keyboard parity, no hover dependency |

Centralize elevation/layer tokens for navigation, menus, dialogs, and toasts. Dialogs and mobile sheets must not compete for focus or place unrelated surfaces above one another.

## 5. Loading and application-state model

### Mandatory visible loading treatment

Every loading state uses a content-shaped skeleton. This applies to route transitions, list refresh, initial page load, inline search, reports, uploads/parsing, dialogs, action-pending regions, and session-dependent content. No spinner-only or plain-text-only visible loading states.

1. Match the skeleton geometry to the final region and preserve dimensions to prevent layout shift.
2. Use a visible token on the actual floor/office surface; no low-contrast `white/10` skeleton on a white surface.
3. Add `aria-busy="true"` to the loading region and one concise assistive status announcement. Mark skeleton shapes decorative.
4. Respect reduced-motion settings. Skeleton still reads clearly without animation; shimmer/pulse is optional decoration.
5. For refreshes, keep valid existing content when safe and skeletonize only the changing region.
6. For scanner workflows, keep input ready and skeletonize only data-dependent result content. A skeleton cannot stand in for scan feedback or server confirmation.
7. For submission, retain the action context and stable button/layout dimensions; skeletonize the pending result/content region and prevent duplicate submit.
8. Error, offline, unavailable, forbidden, and empty states are not loading states. Render their distinct canonical copy and recovery actions.

### State matrix for every route/component

| State | Visual | Behavior/copy requirement |
|---|---|---|
| Initial loading | Content-shaped skeleton | Busy region + concise AT announcement |
| Refreshing | Skeleton in updating region; retain safe stale content | Announce refresh without hiding existing confirmed data |
| Empty | Empty illustration/icon if useful, plain explanation | State what is absent and next action |
| No results | Stable results frame | Suggest clear filters, broaden query, or retry |
| Validation | Field-level message and summary as needed | Identify field and correction; preserve entered values |
| Error/unavailable | Alert/state panel | What happened, useful context, direct recovery |
| Offline/retrying | Connectivity state and affected action | Never imply a queued/committed result that is not confirmed |
| Success | Confirmed result | Only after authoritative confirmation; offer next useful action |
| Forbidden | Access explanation | No protected record details |

All text follows `specs/00-steering/error-message-writing-guide.md`.

## 6. Motion and visual feedback proposal

- Use motion only to show cause, hierarchy, or state change. No decorative chart entrances or staggered content reveals on mobile.
- Proposed desktop timing for review: microinteraction 100ms; hover 150ms; tooltip/menu 180ms; dialog 220ms; sidebar 250ms; complex transition 350ms; chart entrance 600ms only on desktop when it adds meaning.
- Tablet: shorter functional transitions; no decorative chart movement. Mobile: reduced motion by default, brief functional touch feedback only. `prefers-reduced-motion` always overrides viewport behavior.
- Skeleton animation is subtle and optional; disable it for reduced motion.
- Prefer solid shadows/borders and opaque floor surfaces over blur/glass.

These motion timings are proposal values and should be approved or revised before implementation.

## 7. Proposed visual examples

### Floor scan screen

```text
┌────────────────────────────┐
│ Pick • 3 of 8              │  16px+ text
│ Scan location              │
├────────────────────────────┤
│ [ Scanner-ready input    ] │  >=56px target
│                            │
│ Current item               │
│ [Item identity, lot, qty]  │
│                            │
│ Expected: 12 boxes         │
│ Scanned:  8 boxes          │
│ [Recovery or mismatch copy]│  >=16px, icon + text
├────────────────────────────┤
│ [ Confirm next step      ] │  >=64px, after validation
└────────────────────────────┘
```

### List loading state

```text
Items                         sr-only: “Loading items”
[search field skeleton     ]  region aria-busy=true
[filter chip] [filter chip]
┌───────────────────────────┐
│ [title]       [meta]      │  geometry mirrors loaded row
│ [supporting detail]       │
└───────────────────────────┘
┌───────────────────────────┐
│ [title]       [meta]      │
│ [supporting detail]       │
└───────────────────────────┘
```

## 8. Rollout proposal

| Stage | Work | Review evidence |
|---|---|---|
| 0. Contract alignment | Confirm token/font source; identify any feature specs that need task amendments; reconcile stale master document | Accepted decision in revision log; owning spec/task map |
| 1. Shared foundations | Semantic tokens/fonts; skeleton primitives; accessible modal; buttons; pagination; shell; shared table foundation | Component states and contrast checks at floor/office surfaces |
| 2. Floor-critical routes | Receiving, putaway, pick, dispatch, scan recovery, inspection and floor-visible shared routes | Role screenshots at 375/430px; keyboard/touch and loading transitions |
| 3. Remaining route sweep | Portal, approvals, inventory, master data, settings, billing, documents, reports, dashboards; migrate/classify each data table using the companion coverage register | Role-route-state and table coverage matrices at 768/1280px and applicable handheld layouts |
| 4. Enforcement and cleanup | Update `/design-system`, remove stale token examples, add design review checks to workflow | Shared examples match runtime; route and state checklist complete |

Before implementation, each slice must map to its owning feature spec and have the required approved task status/sign-offs. Where the target presentation changes approved workflow behavior, amend the owning feature spec and obtain its normal approval first.

## 9. Approval record

Product Owner approved use of this proposal for receiving, Master Inventory pallet, pick-list, dispatch, WRR, CIPL, and DRA interface work on 2026-12-18. Apply the approved source hierarchy, semantic UI feedback, responsive sizing, shared component architecture, and state coverage to those routes. HIG recommendations are adapted to accessible web patterns; this does not claim Apple-platform conformance. No global token/font migration is included.
