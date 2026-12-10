# BoardUI adoption — amendment draft (2026-12-10)

**Status: Approved** (C1–C5 resolved in `revision-log.md`, 2026-12-11; free-tier components only until the licence text is recorded). Application code may not be written until this amendment is approved by both sign-offs and its items are added to the owning specs as approved `tasks.md` entries (`implementation-brief-2026-12-10.md`, approval gate).

**Product Owner sign-off:** Lauren — 2026-12-11
**Second approver sign-off:** Andj — 2026-12-11

Supersedes the component-architecture part of `shared-ui-board-components-amendment.md` once approved. Until then that draft's six decisions still stand.

## 1. Request

Use the third-party BoardUI component kit for the dashboard, data tables, settings, sidebar, dropdown hierarchy, headings, and component styles across the app.

## 2. What BoardUI is (verified from public sources only)

- **Public sources:** a React design system with about 103 components, including 19 charts, built on React, Tailwind CSS v4, and React Aria. It is delivered as source copied into the repo by a CLI (`npx boardui add <name>`), not as an npm runtime dependency. Source: [21st.dev BoardUI listing](https://21st.dev/@boardui/library/boardui) and [Product Hunt launch](https://www.producthunt.com/products/boardui?launch=boardui).
- **Install flow (third-party mirror, unverified):** `npx boardui@latest init -y` then `npx boardui@latest add <names> --yes`. Source: [SkillsDirectory mirror](https://www.skillsdirectory.com/skills/boardui-boardui). BoardUI's own docs were not reachable from this environment.
- **Licence:** the launch post says the free tier is MIT and Pro is a one-time payment from €149. **Not verified.** The GitHub repository was not reachable (HTTP 403 from this environment), and this repo's session is scoped to `laurenjXD/dyna-serv-wims`, so the repository was not attached.

The GitHub address in the request (`github.com/BoardUI/boardui`) is therefore **not verified** as the official source. A different project, `midub/boardui` (an IPC-2581 PCB viewer), also uses the name and is not relevant.

## 3. Conflicts with our current repo and approved decisions

| # | Conflict | Where | Why it matters |
|---|---|---|---|
| C1 | **Dashboard UI is "own components plus Recharts; no admin template."** Adopting a kit for the dashboard reverses this. | `implementation-brief-2026-12-10.md` WP11, U2 | Approved decision. Needs the Product Owner to reverse it explicitly. |
| C2 | **Tailwind version.** Repo is on Tailwind `^3.4.15`. BoardUI targets Tailwind v4. | `package.json` | Tailwind v4 migration touches every component and the token config (`tailwind.config`), so it is a whole-app change, not a drop-in. |
| C3 | **Accessibility primitive.** WP9 specifies **Radix Dialog** for the modal. BoardUI is built on **React Aria**. Repo has neither. | brief WP9; `shared-ui-board-components-amendment.md` §4.1 | We must pick one, not both. |
| C4 | **Licence and tier.** Free tier MIT (claimed), Pro paid. Dashboard, table, and settings components may sit in the paid tier. | Launch post (unverified) | Copying paid source into a repo needs a licence check first. |
| C5 | **Copy-in ownership.** Copied source becomes ours to maintain. Upstream fixes do not arrive automatically. | CLI model | Needs an owner and an update policy. |

## 4. Decisions needed (open)

1. **C1:** Do you reverse U2 so the dashboard uses BoardUI components? (Recommended: yes, for the dashboard, tables, and navigation shell only. Charts stay on Recharts unless BoardUI charts are verified.)
2. **C2:** Approve a Tailwind v3 → v4 migration as its own approved slice, before any BoardUI component is copied in. Or keep v3 and use only BoardUI components that support it (to be verified).
3. **C3:** Choose React Aria (matches BoardUI, recommended) or Radix (matches WP9). If React Aria, WP9's "Use Radix Dialog" line is superseded.
4. **C4:** Confirm which BoardUI components are free (MIT) and which are Pro, and whether the Pro licence permits copying into this private repo. Provide the licence text.
5. **C5:** Name an owner for copied BoardUI source and an update policy (pin a version, review upstream changes manually).
6. **Verification before adoption:** provide the official BoardUI docs URL and a confirmed GitHub repository URL you own or can grant access to. A spike will then compare two or three candidate components (table, sidebar, dropdown) against our floor rules (64px primary CTA, no glass, 44px/56px targets) before any migration.

## 5. What is blocked

- Copying any BoardUI source into `components/`, `app/`, or `lib/`.
- Running `npx boardui init` or `add` in this repo (it writes styles, utilities, and agent rule files).
- Any Tailwind upgrade.
- The dashboard, table, settings, and sidebar migrations.

## 6. Proposed sequence once approved

1. **Spike (docs + a scratch branch that is not merged):** install BoardUI in an isolated copy, compare the table, sidebar, and dropdown against the floor rules, and record licence findings.
2. **Decision record:** revision-log entry for C1 to C5 with both sign-offs.
3. **Tailwind v4 slice** (if approved under C2), with its own tests and build check.
4. **Component slices:** one component family per commit (sidebar, dropdown, table, settings, headings), each with a failing test first, then implementation, then a screenshot at 375/430px and at office width.
5. **Retire replaced components** in `components/ui` only after every caller is migrated.

## 7. Findings from the 2026-12-10 probe (no repo or app code changed)

- **npm package:** `boardui` v0.5.12, MIT, is the CLI only. Its declared repository is `mertcanesmergul/boardui`, which is not the `BoardUI/boardui` URL in the request. The official repository still needs confirming.
- **Where code comes from:** components are fetched from `https://www.boardui.com/r` (free) and `https://www.boardui.com/api/pro/r` (Pro, licence-checked against `/api/licenses`). The sandbox proxy returns HTTP 403 for `www.boardui.com`, so no component source could be inspected. Allowing that host is a network decision for the workspace owner.
- **Intrusive init:** `npx boardui init` writes `AGENTS.md`, appends to `CLAUDE.md`, replaces the `globals.css` import, and creates `.claude/skills/boardui`. Those files govern this repo. Do not run `init` here. Copy approved component files only, reviewed by hand.
- **Telemetry:** the CLI sends anonymous events to `boardui.com/api/cli/telemetry` and an MCP analytics stream to PostHog (`eu.i.posthog.com`). Any run must set `BOARDUI_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`.

## 8. What is needed to proceed

1. Second sign-off on U2 reversal and on the React Aria vs Radix choice (C1, C3).
2. Workspace owner to allow `www.boardui.com` for the sandbox, or supply the component source files directly.
3. Confirmation of the official BoardUI repository and the licence tier of each component to be used.

## 9. Registry findings (after the host was allowed on 2026-12-10)

Read from `https://www.boardui.com/r/<name>.json` into a scratch folder. Nothing was copied into the repo.

- **`button`**: registry type `registry:ui`, no `pro` flag, file `components/base/buttons/button.tsx` (about 9 KB). Imports only `react`, `@/utils/cx`, and `@/utils/directional-icon`. It uses no React Aria and no Radix. Dependencies come through registry items `cx` (needs `tailwind-merge@^3.6.0`) and `directional-icon` (needs `@remixicon/react@^4.9.0`).
- **`globals`**: `styles/globals.css` uses `@import "tailwindcss"` (Tailwind v4 syntax), and depends on registry items `theme` and `typography`. This is the Tailwind v4 requirement (C2) in concrete form. Our repo is on Tailwind 3.4.
- **Licence:** the registry JSON carries no licence field. The MIT claim in the npm package applies to the CLI, not to the component source. Component licence still needs confirming from BoardUI.

**Consequence:** `button` can be ported with its utilities and an adapted class map. Anything that depends on `globals` (theme tokens, typography, most of the kit) needs the Tailwind v4 slice first.
