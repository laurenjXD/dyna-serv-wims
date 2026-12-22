# Brand Alignment Audit and Recommendation — 2026-12-03

**Status:** Recommendation for Product Owner review  
**Purpose:** Compare the supplied company brand artwork/colors with the WIMS design references and current runtime.  
**Decision boundary:** The user's message makes the company logo and brand color scheme fixed inputs. The remaining UI is ours to design using usability, accessibility, and operational needs. This is a proposal, not implementation approval.

## 1. Instructions vs. decision

The supplied PDF is company design material. Its content is evidence of the intended company identity, not a separate instruction to copy all visual or layout choices into WIMS. The user's instruction is the controlling decision for this task:

1. Keep the official logo.
2. Keep the company's color scheme.
3. Decide the remaining product design from good practice for this warehouse system.

No PDF statement should be taken to approve app code, alter product workflows, or override the repo's feature/spec approval gates. Documentation can be proposed now; production code still waits for its approved owning tasks.

## 2. Brand evidence and palette

The PDF's logo artwork visibly uses a blue globe and red Dyna-Serv wordmark. The PDF's recurring vector color values and the existing brand-token transcription in the repository identify the principal colors below. A nearby color can appear in vector anti-aliasing; the table uses recurring exact PDF colors and current established token roles.

| Role | Color | Recommended WIMS use |
|---|---:|---|
| Brand navy | `#071A63` | Dark shell accents and strong branded surfaces |
| Brand blue | `#0A2FAE` | Primary interactive accent, links, active controls, floor primary actions |
| Deep blue | `#08248A` | Pressed/hover state for blue controls |
| Brand red | `#D40007` | Brand accent and destructive emphasis; never the only meaning of an error/status |
| Soft blue | `#8CA0E0` | Decorative/icon/selected fills; avoid small text on light surfaces |
| Pale blue | `#B9C6F5` | Supporting decoration and selected backgrounds |
| Slate | `#5A6787` | Secondary text on white/light surfaces |
| Ink | `#33414F` | Primary UI text on white/light surfaces |
| Pale canvas | `#F3F6FE` | App canvas; alternatively retain compatible existing `#EEF2FF` for continuity |
| Border | `#DDE4F7` | Hairline dividers and control boundaries |

These colors are visible in the PDF vector data; exact usage roles come from the repo's existing transcription and this proposal's UX recommendations. Do not replace the official mark with text, recolor it, distort it, or add effects. Use the supplied logo asset at its original aspect ratio with a background that preserves its original red and blue. `public/logo-hd.png` contains the full blue globe/red wordmark matching the PDF mark; the authenticated shell and login already reference this asset.

## 3. How the systems differ

| Concern | Supplied brand identity | Current steering/runtime | Finding |
|---|---|---|---|
| Logo | Blue globe + red Dyna-Serv wordmark | `/logo-hd.png` used in login/shell and print defaults | Identity is present; keep it and use the original asset/variant |
| Core brand blue | PDF/runtime `#0A2FAE`, navy `#071A63`, deep blue `#08248A` | Newer `ui-ux-design-plan.md` uses `#2563EB` and `#1E3A8A`; Tailwind still has the PDF-aligned colors | Runtime is closer to the supplied identity; the newer plan drifted away |
| Core brand red | PDF `#D40007` | Newer plan uses semantic red `#EF4444`; Tailwind uses `#D40007`; revision history records an earlier PO accent red `#FF2929` | Values and roles conflict; pin the PDF value for identity and design status roles separately |
| Secondary accent | PDF includes soft blues (`#8CA0E0`, `#B9C6F5`) | Newer plan uses violet `#7C3AED`; revision history used an indigo palette | Violet/indigo is not needed to express the supplied blue/red identity |
| Neutrals | PDF uses ink/slate `#33414F` / `#5A6787`, pale canvas/border values | Newer plan uses `#0F172A` / `#64748B`, canvas `#F3F6FC`; Tailwind uses `#33414F` / `#66789A`, canvas `#EEF2FF` | Compatible direction, but token values need one accessible mapping |
| Typography | Logo wordmark is distinctive artwork | Steering says DM Sans + Glacial Indifference; Tailwind names Etna/DM/Glacial; layout imports Inter + JetBrains Mono; 2026-08-09 revision record approved Inter + JetBrains Mono | Use the latest recorded product direction (Inter UI, JetBrains Mono only where useful) and wire actual weights. Keep the logo's letterforms in the asset |
| Surfaces | Identity supplies logo and colors | Latest steering plan favors solid light surfaces; old `MASTER.md` describes dark-floor and glass-office rules in places | Use solid, calm surfaces and floor-first hierarchy; glass is unnecessary for warehouse workflows |
| Tables/layout | Company identity is not a warehouse workflow specification | WIMS plan has mobile scanner rules and many table implementations | Use product workflow and accessible table patterns; do not copy marketing layouts into operational screens |

## 4. Contrast check and color-use decision

Computed contrast against white for recurring PDF colors:

| Foreground | Contrast on white | Recommendation |
|---|---:|---|
| `#071A63` | 15.71:1 | Strong text/surface contrast; neutral ink is preferred for long body copy |
| `#0A2FAE` | 10.34:1 | Excellent for white-label controls and links; meets 7:1 floor target |
| `#08248A` | 12.89:1 | Excellent pressed/active blue |
| `#D40007` | 5.52:1 | Passes 4.5:1 AA for white normal-size text, not the 7:1 floor target |
| `#5A6787` | 5.64:1 | Suitable secondary text on white; verify on tinted surfaces |
| `#33414F` | 10.45:1 | Strong primary text on white |
| `#8A97B5` | 2.93:1 | Decorative/non-text only on white; not body text |

**Recommended role mapping:**

- Use brand blue `#0A2FAE` with white labels for primary floor actions. Its contrast is 10.34:1, preserving the brand while meeting the 7:1 floor target. Use `#08248A` for pressed/active feedback.
- Keep brand red `#D40007` visible and use it for destructive emphasis where appropriate. It passes AA with white text, but not the floor 7:1 target. Do not use it as a floor time-critical primary CTA. Destructive controls need clear text/icon and a high-contrast treatment; red alone is not enough.
- Keep success/warning/error status semantics distinguishable from brand decoration. Every status includes a text label/icon, and red is never the sole error signal.
- Use `#33414F` and `#5A6787` for reading text, `#F3F6FE` for the page background, white surfaces, and `#DDE4F7` dividers. Reserve soft blue swatches for fills/icons, not small text.

## 5. Product UX decisions to retain

- Mobile-first, scan-ready floor flows; no dense table on active scan loops.
- Floor text >=16px, default targets >=56px, primary actions >=64px, one clear next step.
- Solid opaque surfaces; no backdrop blur on floor workflows.
- Visible keyboard focus, AA text contrast, 7:1 for critical floor copy, semantic state labels, and reduced motion.
- Skeleton visuals for every visible loading state, with screen-reader status and scanner readiness preserved.
- Native semantic tables by default; responsive layout per table task; grid semantics only for spreadsheet-like behavior.
- Inter typography for the interface and optional JetBrains Mono for codes/barcodes. Do not adopt extra type families because the logo wordmark has a serif style.

These are product decisions, not instructions asserted by the PDF.

## 6. Repository conflicts to resolve in the proposal

1. `specs/00-steering/ui-ux-design-plan.md`'s Vibrant Blue/Violet/Red scheme conflicts with the supplied official brand palette. The user's latest direction makes the company colors the proposed identity tokens; keep workflow/accessibility rules and amend color decisions through normal review.
2. `design-system/dyna-serv-wims/MASTER.md` is stale: its `#002060` / `#2E4094` / `#E30613` set and four-font palette do not match the supplied PDF colors or later typography decision in the revision log.
3. The 2026-08-10 revision log records `#FF2929` and an Indigo accent refinement, while current Tailwind uses `#D40007` and PDF vector colors show `#D40007` / `#0A2FAE` / `#071A63`. The user's latest direction selects the supplied company palette for the new proposal; update revision history only after approval.
4. Runtime classes still mix semantic and old brand aliases. Preserve the outward swatches while mapping tokens cleanly; avoid a disruptive rename or unrelated component rewrite.

## 7. Recommendation

Retain the exact company logo and the PDF's navy/blue/red swatches. Rebase product color tokens on the PDF palette, use the strong official blue for floor primary actions, and use neutral ink/slate for readable content. Preserve mobile-first and accessible WIMS interaction rules. Use Inter for UI text and JetBrains Mono selectively for identifiers. Use solid, simple surfaces and a consistent radius/spacing system. Classify each table by purpose before consolidating, and keep every visible loading state skeleton-based.

The choice is a brand-faithful, task-focused application: familiar Dyna-Serv identity at the top layer, with clean hierarchy and accessibility underneath. Do not copy brochure-specific typography, decoration, or layout into the warehouse interface.

## 8. Review evidence and limits

- Visually compared the full-color logo asset and logo artwork in the PDF.
- Sampled PDF vector colors and compared their recurring swatches with the latest steering color/typography sections, Tailwind tokens, root font imports, global CSS, and brand-system transcription.
- The PDF's written text is converted to vector outlines in the local file, so detailed text clauses such as clear-space/minimum-size requirements weren't searchable. This recommendation doesn't invent those rules. If exact reproduction constraints matter, provide a selectable-text or page-rendered readable copy.
- No application code or canonical steering document was changed in this audit.

## 9. Approval requested

Review the palette mapping, blue floor CTA choice, logo handling, typography, and surface direction. On approval, reconcile the steering color/type sections and record the decision in `revision-log.md`; then implement only where owning tasks allow it.
