# BoardUI adoption — slice plan (2026-12-11)

Governed by `boardui-adoption-amendment.md` (Approved 2026-12-11; C1–C5 resolved in `revision-log.md`). One slice per commit, in this order. Each later slice starts only after the previous one is committed and has passed the design-system-auditor.

## Standing rules (every slice)

- Visual layer only. No change to business logic, state machines, permission checks, calculations, or server actions.
- Never run `npx boardui init`. Copy only the component files named in the mapping, reviewed by hand, from the free registry path (`https://www.boardui.com/r/<name>.json`). Any CLI use sets `BOARDUI_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`. Free tier only until the component licence text is recorded (C4).
- Each copied file carries a header with source URL, fetch date and registry version (C5). Owner: jaime.t.quidit.jr.
- React Aria is the dialog/accessibility primitive. Radix is not mixed in (C3).
- **Same design style on mobile and desktop** (Product Owner direction, 2026-12-11): same tokens — colours, type family, radii, borders, shadows, component styling. Sizing still follows `ui-ux-design-plan.md` §3: primary actions >= 64px, other controls >= 56px (floor) / 44px (office), floor text >= 16px, no backdrop-blur or glass, skeletons not spinners, no raw hex (brand blue `#0A2FAE`, navy `#071A63`, red `#D40007` via tokens).
- The floor bottom tab bar stays (spec 05). BoardUI's sidebar replaces only the office/party sidebar and its narrow-screen overlay; the bottom bar is restyled with the same tokens.
- Process per slice: failing test first (RED), implement (GREEN), then typecheck, lint, `npx vitest run`, `next build`; check in a real browser at 375px and 1280px with a seeded role; design-system-auditor hand-off; report files changed, test counts before/after, screenshots checked, and any assumptions.

## Slices

| # | Slice | What changes | Status |
|---|---|---|---|
| 0 | **Spike** (docs + scratch, not merged) | Compare Table, Sidebar, Dropdown against the floor rules; record licence status. Findings in `boardui-spike-findings.md`. | Done 2026-12-11 |
| 1 | **Tailwind v4 migration** | Tailwind 3.4 to 4; tokens moved to CSS-first config with no visual change; renamed/removed utilities fixed across the app. No BoardUI component copied. | Committed `61733a8f` on `claude/boardui-tailwind-v4-afc4c9` (not pushed). Typecheck clean, lint 0 errors (157 baseline warnings), 2798 tests passing (was 2767), build green. |
| 2 | **Sidebar / shell** | BoardUI sidebar for office and party layouts; floor bottom tab bar restyled with the same tokens, behaviour unchanged. Role-based menu filtering untouched. Trim the sidebar's 13 registry dependencies to what is needed. | Done 2026-12-11 on `claude/boardui-sidebar-resume-7c57e4` (not pushed). Copied: `cx`, `counter`, `kbd`; `sidebar` trimmed to `components/global/BoardUiSidebar.tsx`. One new dependency (`tailwind-merge`); React Aria and `@remixicon/react` not needed. **Not browser-checked** — no Supabase credentials in this environment. |
| 3 | **Dropdown / select** | BoardUI dropdown and select on React Aria. Row heights and text size overridden to meet the 44/56px and 16px rules. | Merged to `v1` 2026-12-11 |
| 4 | **Table + pagination** | Table folded into the existing `DataTable`; one density (no 64px tier — no steering document asks for one), 72px stacked card on floor surfaces. | Merged to `v1` 2026-12-11 |
| 5 | **Settings** | Settings screens restyled with the new components. Settings modal only if the mapping requires it. | Not started — unblocked now that 3, 4 and 7 are merged |
| 6 | **Headings** | Heading/typography tokens applied across screens, with the 16px floor minimum. | Merged to `v1` 2026-12-11 |
| 7 | **Buttons / inputs** | BoardUI `button` and `input` with floor sizes (primary >= 64px). Needs `cx`, `directional-icon`, `tailwind-merge`, `@remixicon/react`. | Merged to `v1` 2026-12-11 |
| 8 | **Retire old components** | Remove the replaced components from `components/ui` only after every caller is migrated. | Not started — **must be last** |
| 9 | **Toast + tooltip** | Shared toast region and BoardUI tooltip. **Office only** (Product Owner, 2026-12-11): floor surfaces stay inline-only, and the absence is pinned by test. | In progress |
| 10 | **Breadcrumbs** | One shared breadcrumb component replacing ~33 ad-hoc trails. **Office only**; floor adds no trails, pinned by test. | In progress |
| 11 | **States** | Empty, loading, skeleton, error, offline, unavailable and status presentation. Carries the floor's entire feedback channel, since 9 and 10 are office-only — audit floor-first. `LoadingSpinner` retires against the skeleton rule. | In progress |
| 12 | **Form controls** | `Checkbox`, `Radio`, `Switch`, `Textarea`, plus Number Field and Time Field for quantity and time entry. Mapping §1 row "Inputs". | Not started |
| 13 | **Surfaces** | `Card`, `Badge`/`StatusBadge` to Chip/Tag Group, `Modal` (React Aria, not Radix — C3), `Tabs` to Tabs/Segmented Control. Mapping §1 rows "Modals", "Badges and status chips", "Tabs". | Not started |
| 14 | **Pickers and search** | `DatePickerField`, `FilterDateInput` to Date Picker/Date Calendar; `SearchInput`, `FilterSelect`, `FilterSearchInput` to Search Field/Combobox. | Not started |
| 15 | **Auth and profile** | `app/login`, `app/accept-invite` to the Auth Card block; `app/(authenticated)/profile` to Avatar. | Not started |

## Open items

- Component licence text still not recorded (C4): free tier only until it is.
- Official BoardUI documentation URL still unverified.
- Not yet checked in a browser: Select trigger height and the table row CSS in BoardUI `globals`.
- Slice ordering after 2 follows the process brief; buttons/inputs may need to move earlier if sidebar or dropdown slices depend on them.

## Remaining work (as of 2026-12-12)

Slices 0–4, 6 and 7 are merged to `v1`. Slices 9, 10 and 11 are in progress.

**Slices still to do, in order**
1. Slices 12 (form controls), 13 (surfaces) and 14 (pickers and search) — independent of each other; each adds tokens to the `@theme` block in `app/globals.css`, so expect to resolve that one file by hand on merge.
2. Slice 15 — Auth and profile.
3. Slice 5 — Settings. Consumes 12's switch and checkbox, so it follows 12.
4. Slice 8 — Retire old `components/ui` components after every caller is migrated. **Last.**

**Mapped surfaces deliberately outside the slice list**

| Mapping row | Why it is not a slice |
|---|---|
| Dashboard Stat Cards (§1 line 29) | Adopting them **reverses approved decision U2** (own components plus Recharts, no admin template). That is a Product Owner decision, not a styling one. `StatCard` keeps its current look until U2 is amended or confirmed. |
| Tree View / Context Menu for the locations hierarchy (§1 line 19) | No tree component exists today, so this builds a new interaction rather than restyling one. It needs its own requirements against spec `01`'s `locations`, not a visual slice. |
| File Upload, Input OTP (§1 line 24) | The floor's scan and upload entry points carry Tier 1/Tier 2 rules. `offline-sync-reviewer` has to see the design before the shell changes. |
| Slider (§1 line 23) | No current surface uses one. Nothing to restyle; adopt it when a spec asks for one. |
| Print templates (§3) | BoardUI is a screen library. Print CSS stays ours. |
| All Pro items | Free tier only until the licence text is recorded (C4). §2 of the mapping lists the free blocks that cover each Pro item we would otherwise want. |

**Work around the slices**
- `boardui-component-mapping.md` is still headed "Draft. Not approved." Its §5 blockers 1 and 2 are now resolved (Tailwind v4 shipped in slice 1; React Aria chosen in C3). Blockers 3–7 stand. The document needs a status pass so it stops contradicting the approved amendment it now sits under.
- Browser check at 375px and 1280px against a seeded floor role and an office role: still outstanding for every merged slice, blocked on Supabase credentials in `.env.local`.
- `--text-label-xs` is used 133 times across 35 files and is never declared; on Tailwind v4 those nodes silently inherit the parent size. Size not yet decided.
- Floor body text still below the 16px minimum: ~34 occurrences in `FloorLanding.tsx`, 6 in `QuickJumpScanner.tsx` including the scanner input at 12px. Slice 4's stacked card is structurally right but still on `text-sm`/`text-xs`.
- `--text-headline-xl` is 44px against §7's 40px; `--text-headline-lg` is 24px against §7's 32px.
- `z-110` in `components/ui/boardui/menu-styles.ts` against `z-1000` in `components/tables/ColumnFilter.tsx:154`.
- `components/ui/pagination.tsx` (1 consumer) duplicates `components/ui/TablePagination.tsx` (7+ consumers). Fold it in during slice 8.
- `specs/05-ui-shell-and-navigation/requirements.md` still says tokens live in `tailwind.config.ts`, removed by slice 1. Needs a Product Owner amendment; flagged, not edited.
- Record the component licence text for C4 and confirm the official BoardUI docs URL.
- Update `gantt-mapping.md` with the BoardUI slices.
