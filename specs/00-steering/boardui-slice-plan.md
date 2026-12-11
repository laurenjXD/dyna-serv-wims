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
| 3 | **Dropdown / select** | BoardUI dropdown and select on React Aria. Row heights and text size overridden to meet the 44/56px and 16px rules. | Not started |
| 4 | **Table + pagination** | Table at `md` (64px rows) for floor-safe screens, skeleton loading; pagination cells resized from 32px. Stays paired with existing data logic. | Not started |
| 5 | **Settings** | Settings screens restyled with the new components. Settings modal only if the mapping requires it. | Not started |
| 6 | **Headings** | Heading/typography tokens applied across screens, with the 16px floor minimum. | Not started |
| 7 | **Buttons / inputs** | BoardUI `button` and `input` with floor sizes (primary >= 64px). Needs `cx`, `directional-icon`, `tailwind-merge`, `@remixicon/react`. | Not started |
| 8 | **Retire old components** | Remove the replaced components from `components/ui` only after every caller is migrated. | Not started |

## Open items

- Component licence text still not recorded (C4): free tier only until it is.
- Official BoardUI documentation URL still unverified.
- Not yet checked in a browser: Select trigger height and the table row CSS in BoardUI `globals`.
- Slice ordering after 2 follows the process brief; buttons/inputs may need to move earlier if sidebar or dropdown slices depend on them.

## Remaining work (as of 2026-12-11)

**Slices still to do, in order**
1. Slice 3 — Dropdown / select.
2. Slice 4 — Table + pagination.
3. Slice 5 — Settings.
4. Slice 6 — Headings.
5. Slice 7 — Buttons / inputs.
6. Slice 8 — Retire old `components/ui` components after every caller is migrated.

**Work around the slices**
- Browser check of slice 2 at 375px and 1280px against a seeded floor role and an office role: still outstanding, blocked on Supabase credentials.
- `specs/05-ui-shell-and-navigation/requirements.md` still says tokens live in `tailwind.config.ts`, removed by slice 1. Needs a Product Owner amendment; flagged, not edited.
- Record the component licence text for C4 (free tier only until then) and confirm the official BoardUI docs URL.
- Browser checks not yet done: Select trigger height; BoardUI table row CSS in `globals`.
- Decide whether buttons/inputs (slice 7) should move before slices 3–5, since dropdown, pagination and settings depend on `button` and `input`.
- Branch handling: the Tailwind v4 commit (`61733a8f`) and the sidebar slice sit on unpushed local branches; decide how and when they merge to `v1`.
- Update `gantt-mapping.md` with the BoardUI slices once the order is confirmed.
