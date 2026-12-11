# BoardUI spike findings (2026-12-11)

Method: registry JSON for `table`, `sidebar`, `dropdown`, `select`, `pagination`, `typography` fetched from `https://www.boardui.com/r/<name>.json` into a scratch folder outside the repo, source extracted and scanned. No `boardui` CLI was run, nothing was copied into the repo, no Tailwind change. Not yet done: rendering the components in a browser at 375px/1280px (needs Tailwind v4 + React Aria installed in an isolated copy).

## Licence / tier
- None of the 90 registry items carries a `pro` flag or a licence field (checked `registry.json` and each item). Items fetched from `/r/` are the free path per the CLI, but the **component licence text is still not recorded**, so C4 stays "free tier only, licence unverified". Any `/api/pro/r` item is out of scope.

## Dependencies
- `table`, `dropdown`, `select`, `sidebar` all need `react-aria-components@^1.17.0` (consistent with C3). `table`, `select` and `sidebar` depend on `globals` (Tailwind v4); `dropdown` and `pagination` depend on `cx` and others but their classes use v4 token utilities too.
- `sidebar` is a block of ~62 KB plus five files and pulls 13 registry items (`avatar`, `button`, `chevrons`, `close-button`, `counter`, `cx`, `direction`, `globals`, `kbd`, `settings-modal`, `template-copy`, `theme-toggle`, `tooltip`) and a logo asset. Large surface to own under C5.

## Against floor rules (ui-ux-design-plan.md §3)
| Component | Finding | Verdict |
|---|---|---|
| Typography | `body-*` tokens are 14px, `body-2` 13px, `caption-1` 12px, `caption-2` 11px. Floor rule: text >= 16px. | **Fails.** Needs a token override on floor screens. |
| Table | Rows `md` = h-16 (64px), `sm` = h-12 (48px) per the file comment; row styling lives in scoped CSS in `styles/globals.css` (not inspected). Uses React Aria collection components. Skeleton loading is the documented pattern. | **Passes on height and loading** at `md`; text size fails as above. Use `md` on floor screens only. |
| Pagination | Page cells are `size-8` (32px), prev/next `Button size="small"`. | **Fails** the 56px floor / 44px office target. |
| Dropdown | Rows `p-2` / `px-2 py-1.5` with 14px text: about 36px high. Panel `p-2.5`. Popover, no blur. | **Fails** 56px floor target; roughly under 44px office. Item padding needs override. |
| Select | Reuses the dropdown menu styles and `input`. Trigger height not confirmed. | **Likely fails**; needs a browser check. |
| Sidebar | Floating desktop panel, 260px expanded / 60px rail. Search pill `h-9` (36px). Uses `blur-[3px]` on collapsing text and an SVG filter, plus `/55` translucent hover backgrounds. No `backdrop-blur` found. Designed for a desktop dashboard, not a thumb-first handheld shell. | **Office-only candidate.** Not suitable for the floor shell without a separate mobile treatment. |
| Raw hex | Only one `#000` (sidebar line 991, SVG filter). Colours otherwise come from BoardUI's own tokens, which do not map to our brand blue `#0A2FAE` / navy `#071A63` / red `#D40007`. | Token mapping required in the Tailwind v4 slice. |
| Spinners / glass | No `animate-spin`, no `backdrop-blur`. | Passes. |

## Conclusions
1. BoardUI components can be used, but **none meet the floor targets as shipped**. Every slice needs size and type overrides (primary >= 64px, controls >= 56px floor / 44px office, text >= 16px on floor screens).
2. Best first candidates: **Table (md)** and **Pagination** (after resizing) for office/desktop screens. **Sidebar** is office-only and heavy. **Dropdown/Select** need row-height overrides.
3. The Tailwind v4 slice must come first: `globals`, `typography`, and token utilities such as `text-body-medium` and `bg-background-primary-default` all require it.
4. Still to verify before the first component slice: component licence text, `styles/globals.css` table row CSS, Select trigger height, and a real-browser check at 375px and 1280px.
