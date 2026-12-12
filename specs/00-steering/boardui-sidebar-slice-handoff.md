# BoardUI sidebar slice — paused hand-over (2026-12-11)

**Status: paused, no application code written.** Branch `claude/boardui-sidebar-535814`, cut from `61733a8f` (Tailwind v4 slice). This file records what was learned and what remains so another session can resume.

## Gate check (done)
- `boardui-adoption-amendment.md` is **Approved** (Lauren, Product Owner; Andj, second approver; 2026-12-11). C1–C5 recorded in `revision-log.md`, 2026-12-11 entry. These files are uncommitted in the main checkout (`C:\Users\jaime.t.quidit.jr\dsw\specs\00-steering\`), not in this worktree.
- Free tier only. Component licence text is now located (MIT, per the Tailwind-v4 session's note `boardui-licence-finding-and-draft-amendment.md` in the shared notes folder), but it is still a draft pending Lauren/Andj; do not add Pro items.

## Decisions from the user (via the parent session)
1. **Keep the floor bottom tab bar** (`tier === "floor"`, spec 05, existing `ShellNavigation` tests). BoardUI's sidebar replaces only the office/party desktop sidebar (`data-testid="desktop-sidebar"`) and its narrow-screen overlay (`MoreOverlay` opened by `mobileNavOpen`). The tab bar's structure and behaviour do not change.
2. **Mobile uses the same visual style as desktop**: same tokens (colours, type family, radii, borders, shadows). The tab bar is restyled with BoardUI tokens, keeping floor sizing: targets >= 56px (primary >= 64px), text >= 16px, no `backdrop-blur`/glass, skeletons not spinners. Record this as a dated `revision-log.md` entry.
3. When done and verified: **commit to this branch without asking again, do not push**, leave unrelated files (e.g. `.claude/launch.json`) unstaged, attribution line `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, report the hash.

## What was learned
- The sidebar registry item (`https://www.boardui.com/r/sidebar.json`) is a ~62 KB monolith (`dashboard-sidebar.tsx`) with Home/Chat/Team tabs, team menu, user menu, settings modal, theme toggle and template-copy. We do not need those; the plan is to copy the leaf registry items verbatim and **adapt only the panel and nav-row styling** into a trimmed shell file, with a header noting source URL, fetch date (2026-12-11) and registry version (C5 pin).
- Registry items fetched into a scratch folder (outside the repo, may be cleared): `sidebar, button, cx, directional-icon, tooltip, avatar, counter, chevrons, kbd, close-button, direction, globals` (all HTTP 200). Re-fetch with plain `curl`; set `BOARDUI_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1` if the CLI is ever used. **Never run `npx boardui init`.**
- Sidebar styling relies on BoardUI tokens not yet in our CSS: `bg-background-secondary-hover`, `from-accent-500 to-accent-600`, `shadow-nav-selected`, `rounded-2lg`, `text-body-medium`, `text-foreground-icon-secondary`, `bg-kbd-background`, `bg-badge-neutral-background`. Their definitions are in the registry `globals` item (`styles/theme.css`, `styles/typography.css`), which was **not yet reviewed**. Map them in `app/globals.css` `@theme`: accent -> brand blue `#0A2FAE` (hover `#08248A`), navy `#071A63`, red `#D40007`. No raw hex outside the theme block.
- BoardUI sizes are below our floor rules (14px body, 36px search pill, 32px cells). Override sizes, keep the look.
- The sidebar has one `#000` in an SVG filter (replace with `currentColor` or a token) and `blur-[3px]` collapse effects (drop them: conflicts with the no-glass and reduced-motion rules).
- `tailwind-merge` `cx` needs its text-style list adapted to our `text-*` tokens (e.g. `text-body-md`, `text-label`), or it will drop them next to colour classes.

## Current code (do not change behaviour)
- `components/global/ShellNavigation.tsx` (~930 lines): `ShellNavigation`, `NavLink`, `MiniNavLink`, `GroupedSections`, `MoreOverlay`. Route filtering via `filterVisibleRoutes`, `selectRoutesForPresentation`, `groupRoutesForSidebar`; active id via `resolveNavigationActiveId`; Ctrl+digit shortcuts; approval count badge (`data-testid="approval-count-badge"`); `resolveShellUserDisplay` for the user card. Keep all of this and all `data-testid`s (`nav-entry-*`, `nav-group-*`, `desktop-sidebar`, `floor-tab-bar`).
- Only caller: `components/global/ShellChrome.tsx` (line ~717). Tests: `components/global/__tests__/ShellNavigation.test.tsx` (754 lines) and `ShellChrome.test.tsx` (1076 lines). Existing tests must keep passing.
- Current look: navy panel (`bg-brand-navy`), white text, pill rows, 72px rail / 272px expanded, fixed under a 76px header. Target look: BoardUI floating panel (light surface, white border, rounded-3xl, gradient selected row, counter pills, kbd pills).

## Remaining work (all of it)
1. `npm install react-aria-components@^1.17.0 tailwind-merge@^3.6.0 @remixicon/react@^4.9.0 --no-audit --no-fund` in this worktree. **Not run**: `node_modules` is absent here and `package.json` is unchanged. Only add what the copied files import (`react-aria-components` only if tooltip is used).
2. Review `globals`, `theme.css`, `typography.css` from the registry; add the needed tokens to `app/globals.css`.
3. **RED**: write failing tests first in `components/global/__tests__/`: BoardUI-styled desktop sidebar renders the same entries per role, selected row has `aria-current="page"` and the selected style, approval counter shows, floor tab bar untouched in structure, no `backdrop-blur`/`blur-[` classes, no raw hex in the new files, 56px+ targets on floor.
4. **GREEN**: copy leaf components into `components/` with the C5 header comment (source URL, fetch date, registry version); build the trimmed sidebar shell; swap it into `ShellNavigation` for the non-floor branch and the narrow-screen overlay; restyle the floor tab bar with the same tokens. Retire the old markup only after every caller uses the new one.
5. Run `npm run typecheck`, `npm run lint`, `npx vitest run` (record counts before and after; the baseline has not been recorded yet), `npx next build`.
6. Browser check at 375px and 1280px with a seeded floor role and an office role. The Tailwind-v4 session found there is no `.env.local` or Supabase credentials in this environment, so authenticated routes redirect to `/login`; this needs credentials or a seeded session from the user. Do not claim "fixed" from source scans.
7. Add a dated `revision-log.md` entry for the "mobile uses the same visual style as desktop" decision (the log lives in the main checkout and is uncommitted; coordinate before editing).
8. Hand off to the `design-system-auditor` agent, then commit (no push) and report the hash.

## Assumptions to confirm
- Trimmed adaptation of the sidebar block (not the whole 62 KB file) is acceptable under "copy only the needed files".
- The office sidebar keeps its collapsed rail and expanded states, driven by the existing `desktopOpen` prop.
- `Collapsible` blur is removed in favour of opacity/max-width only.

## Noted, not acted on
- The `npm audit` hook flagged high/critical findings in existing dependencies (e.g. `@sentry/nextjs` critical, fix available at 10.78.0; `brace-expansion` high; dev-tool moderates). They are unrelated to this slice and untouched. The user did not answer whether to fix them first.
- `specs/05-ui-shell-and-navigation/requirements.md` still says tokens live in `tailwind.config.ts` (file no longer exists). Needs a Product Owner amendment.
