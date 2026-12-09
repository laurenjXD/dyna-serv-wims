# Design System Audit Remediation Plan

**Date:** 2026-12-03  
**Status:** Draft plan for implementation  
**Scope:** Cross-screen visual, interaction, accessibility, and loading-state fixes

This document turns the source audit of the current application into an ordered fix plan. The audit inspected all 75 `page.tsx` routes and traced their imported local UI components. The authenticated browser review stopped at sign-in, so this is a source-level audit; the implementation still needs signed-in visual review at the listed viewport sizes.

The Product Owner's direction for this plan is that **every visible loading state uses skeleton UI**. Spinners and plain loading text must not be the only visual loading treatment. Screen-reader status text remains required and may be visually hidden while the skeleton is shown.

This is a planning document. It does not amend feature contracts, claim verification, or authorize application-code changes. Before implementation, reconcile the work with the owning approved feature specs and record any required task changes and sign-offs under the repository's normal approval rule.

## 1. Audit findings and required fixes

### 1.1 Floor navigation and scan workflows

1. **Raise floor navigation label readability.** `components/global/ShellNavigation.tsx` renders mobile floor tab labels at 11px. Use the approved floor text size (16px minimum); preserve the 56px minimum tab target and safe-area spacing. Check truncation at 375px and 430px widths.
2. **Make receiving text readable on floor.** The receive page and putaway selector contain 11px, 12px, and 14px text, including box numbering, warnings, helper copy, and line metadata. Bring all floor-visible text to at least 16px and use the high-contrast on-surface token for essential instructions and scan results.
3. **Remove blur from floor surfaces.** Remove `backdrop-blur` from the receiving sticky action region and the floor scan-discrepancy dialog. Keep floor surfaces opaque and ensure the primary action remains visible and stable while scrolling.
4. **Correct dispatch sizing and text.** The dispatch primary action is 56px high instead of the 64px floor minimum. Its interactive checklist contains text below 16px and quantity controls as small as 36px. Raise the primary action to at least 64px, other floor controls to at least 56px, and floor text to at least 16px.
5. **Keep floor scan recovery touchable.** The scan-discrepancy dialog has 44px action buttons. Increase them to the 56px floor minimum, with clear primary/secondary hierarchy and visible press and keyboard-focus states.
6. **Check shared screens at the floor tier.** Audit `/inventory`, `/receiving`, `/outgoing`, `/profile`, and other routes shown to Warehouse Staff for floor text, touch targets, contrast, and mobile layout. Shared route pages can render in the floor tier, so office-only sizing cannot be assumed safe there.

### 1.2 Shared accessibility and mobile controls

1. **Meet text contrast.** The configured `text-grey`/`text-secondary` color `#66789A` measures 4.45:1 on white. Replace it for normal text with a token that meets at least 4.5:1; use a 7:1 contrast target for time-critical floor instructions and scan states. Recheck every affected state, not just the token sample.
2. **Fix shared modal focus behavior.** `components/ui/Modal.tsx` sets `role="dialog"` and `aria-modal` but does not move focus into the dialog, contain Tab/Shift+Tab, or restore focus to the trigger. Add focus entry, focus containment, Escape behavior, and focus restoration. Give the dialog an accessible name even when a visible title is absent. Make the close target at least 44px on office screens and 56px when used on floor.
3. **Raise shared pagination targets.** `components/ui/TablePagination.tsx` uses 32px page-size controls and compact pagination actions. Set office controls to at least 44px and floor controls to at least 56px, while preserving a usable mobile wrap/reflow.
4. **Audit keyboard and touch states on all routes.** Verify focus visibility, accessible names for icon-only controls, label-to-input associations, active/press feedback on touch surfaces, and no hover-only action. Do not remove the browser focus outline without an equally visible replacement.

### 1.3 Typography and token consistency

1. **Load the configured brand fonts.** The app imports Inter and JetBrains Mono, while `tailwind.config.ts` configures Etna Sans Serif / DM Sans / Avenir Next for headings and Glacial Indifference / Inter for body and labels. Ensure the approved heading and body fonts are actually available at the weights used, remove unintended fallbacks, and align `app/layout.tsx`, Tailwind, global CSS, chart SVG labels, and the `/design-system` showcase.
2. **Use shared color tokens in UI and charts.** Replace undocumented literal colors and one-off palette classes where they encode brand or semantic status. Keep chart-library inline styles tied to the same canonical token values. Status must remain understandable without color alone.
3. **Remove contradictory demonstrations.** Update the `/design-system` page so its examples demonstrate the same fonts, sizes, target sizes, contrast, and loading patterns used by production routes.

## 2. Loading-state standard: skeletons everywhere

### 2.1 Required visual treatment

- Every runtime loading state uses a skeleton shaped like the content that will appear: page header, cards, table rows, form sections, chart regions, document previews, dialogs, and inline result areas.
- Do not show a spinner, rotating icon, or a plain `Loading…` string as the visual loading indicator. Replace `LoadingSpinner` and spinner-based `Button.isLoading` presentations with skeleton treatments as their runtime call sites are migrated.
- Preserve the final layout's dimensions so content does not jump when data arrives. Use route-specific skeletons where a generic card/table skeleton does not match the page.
- Use an office, party, or floor-appropriate skeleton surface. The current floor skeleton uses `bg-white/10`; because floor pages currently use a white surface, this treatment is too faint. Choose a visible token-based skeleton color for each actual surface.
- Respect reduced-motion preferences. Skeletons must remain visible and understandable with animation disabled. Any pulse/shimmer must be decorative and motion-safe.

### 2.2 Accessibility and truthful state

- Set `aria-busy="true"` on the region that is loading and provide one concise status announcement, such as a visually hidden `Loading inventory` label. Mark repeated skeleton shapes as decorative so assistive technology does not announce each block.
- A skeleton is not an empty state, an error, or proof of success. On success, replace it with confirmed data; on failure/timeout, replace it with the canonical unavailable/error state and recovery action.
- Keep any existing records visible during a refresh when safe; show skeletons only in the regions being refreshed and identify that refresh accessibly. Do not replace valid data with a fake zero or empty state.
- For button/form pending states, preserve the action's size and surrounding context, prevent duplicate submission, and show a skeleton in the pending content area. Keep an accessible status message such as `Saving` or `Submitting` for screen readers. Physical actions remain pessimistic: no success state until the server confirms the movement.
- For file parsing, report generation, and other asynchronous work, use a skeleton in the result/preview area while keeping the selected file, task context, and safe cancel/recovery controls visible.
- For camera/scanner workflows, keep scanner input available as soon as possible. Skeletonize data-dependent instructions/results, not the scanner-ready control itself. A skeleton must never delay or impersonate a scan confirmation.

### 2.3 Current loading implementation to migrate

- `app/(authenticated)/loading.tsx` currently shows a spinner and loading text; replace it with an authenticated-shell/page skeleton and a longer-wait recovery state.
- `app/(authenticated)/settings/loading.tsx` already uses skeleton shapes, but needs shared tokens, surface-aware contrast, reduced-motion behavior, and spacing review.
- `components/ui/WorkflowState.tsx` already renders a `SkeletonCard` for its loading kind. Keep that behavior, add accessible busy/status semantics, and provide better-matched skeletons for table, form, and page contexts.
- `components/ui/LoadingSpinner.tsx` and `components/ui/Button.tsx` still expose spinner-based pending UI. Migrate their runtime callers before removing or deprecating the spinner API.
- `components/global/ShellStateView.tsx` currently renders text-only loading/progress states for session checks, route transitions, retrying, and sign-out. Keep truthful state copy for assistive technology and pair it with a skeleton visual where content is loading. Do not skeletonize terminal error, forbidden, offline, timeout, or empty states.
- Inline upload/parse, data-fetch, and modal states across route components must use the same standard; route-level fallbacks alone are not enough.

## 3. Delivery order

1. **Shared foundations:** resolve the exact font/token source, improve text-secondary contrast, build surface-aware accessible skeleton primitives, and repair shared modal focus behavior.
2. **Floor-critical screens:** mobile navigation; receiving/putaway; pick/dispatch; scan discrepancy; warehouse-staff views of inventory, receiving, outgoing, and profile.
3. **Shared office and portal components:** pagination, tables, filters, forms, dialogs, dashboards, reports, billing, documents, settings, and portal loading/empty/error states.
4. **Route loading sweep:** add or update route-level and component-level skeleton states for all route families. Remove runtime spinner-only states and verify loading-to-success/loading-to-error transitions.
5. **Visual verification:** use seeded accounts for Administrator, Supervisor, Warehouse Staff, and Organization User. Review each applicable route at 375px and 430px, plus 768px and 1280px. Capture before/after screenshots for changed routes and inspect loading, loaded, empty, unavailable, error, and offline states where applicable.

## 4. Acceptance criteria

- All 75 route pages and their imported UI components are reviewed; each loading state has a recorded owner and a skeleton/loading design.
- No runtime route, component, button, upload, or modal presents a spinner or plain text as its only visible loading treatment.
- Skeletons preserve the layout of final content, use a visible surface-appropriate token, and support reduced motion and assistive-technology status.
- Floor-visible text is at least 16px; floor default controls are at least 56px; floor primary actions are at least 64px. Office controls are at least 44px.
- Normal text contrast meets 4.5:1; time-critical floor text meets the approved 7:1 target.
- Floor screens contain no backdrop blur, hover-only interaction, or success indication before server confirmation.
- Shared dialogs name themselves accessibly, manage focus on open/close, and keep keyboard focus within the active dialog.
- Authenticated visual review covers all applicable routes and roles at handheld, tablet, and desktop widths. Source scans alone do not satisfy this criterion.

## 5. Implementation gate and verification record

This document does not replace any feature's `requirements.md`, `design.md`, or `tasks.md`. Before code work, map each delivery slice to its owning approved spec and ensure the task status and required sign-offs authorize implementation. If the work changes a feature contract, update that feature's spec first and follow its approval process.

Record implementation and verification results here only after each slice is completed: affected routes, test/browser role and viewport, screenshots, accessibility/contrast results, loading-state transitions reviewed, tests actually run, and known follow-up items. Do not mark a slice complete from a source scan or a screenshot of only the loaded state.
