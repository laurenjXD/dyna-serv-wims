# Mobile accessibility remediation

## Implemented

- Shared dialogs use Radix for naming, keyboard focus containment and restoration. Floor surfaces use larger close controls and text.
- Floor pagination and action controls use the approved 56px and 64px targets. Pending floor actions and scanner initialization use skeleton feedback.
- Scan routes hide global navigation and chrome, including nested pallet steps. Scan discrepancy dialogs retain keyboard focus and return focus to scanning.
- Receiving, pallet creation and placement, pick review, dispatch, Inventory and Outgoing received floor readability and interaction improvements. Location selection supports keyboard and scanner input with accessible feedback.
- The CIPL import and profile permissions dialogs use the shared accessible dialog. CIPL inputs have associated labels and visible focus.
- Shared floor styling preserves office presentation and increases small text and control sizes on the shared queue pages.

## Verification

Focused Vitest suites passed for shell navigation, scan routes and feedback, dialogs, receiving and pallet forms, scanner, picking, dispatch, Inventory and Outgoing. The full repository typecheck passed. A shell logo test initially failed after the image component change and passed after preserving the original asset URL.

Playwright passed six tests at 375 × 667, 430 × 932, 768 × 1024 and 1280 × 800. The local fixture uses shared application components with synthetic workflow data. It checks reflow, keyboard scanning and selection, discrepancy dialogs, focus, selected action contrast, dark mode, reduced motion and simulated offline recovery. Screenshots are in `docs/mobile-audit-evidence/`. Run `npm exec -- playwright test --config playwright.mobile-audit.config.ts` to repeat the checks.

The full unit run passed 3,700 of 3,701 tests with one inventory module import timeout during concurrent machine load. The inventory suite passed all four tests on a separate rerun. Dialog menus are covered by the dashboard tests, which also passed on a separate rerun.

The production build passed in a separate copy on the D: drive after the checkout build ran out of space on C:. Scoped ESLint passed with two warnings in the scanner component. The build emitted dependency and CSS optimization warnings.

## Remaining checks

- Run authenticated visual and interaction checks at 375px and 430px, plus tablet and desktop. Include screen readers, keyboard navigation, large text, dark mode and reduced motion. The local fixture does not verify complete authenticated routes or roles.
- Verify time-critical contrast against actual rendered surfaces and confirm primary actions remain visible with a mobile keyboard open.
- Exercise real scanner hardware, offline recovery and server-confirmed physical commitments in the receiving, picking, dispatch, transfer and inspection journeys.
- Continue the route-wide loading-state and contrast review. This pass covers the mobile findings and selected operational screens; it does not certify every route or role.

The approved design references and feature contracts remain unchanged. This remediation did not initiate a deployment or modify production data.
