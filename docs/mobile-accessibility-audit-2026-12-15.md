# Mobile accessibility and usability audit

**Date** 2026-12-15

**Result** Remediation and authenticated device verification required

**Method** Source review of shared mobile components and representative operational routes. No application changes or production transactions were made.

## Reference standard

Use `specs/00-steering/ui-ux-design-plan.md` for workflow and responsive rules, `design-system-audit-report-2026-12-03.md` and `design-system-audit-remediation-plan.md` for the audit criteria, and `brand-alignment-audit-2026-12-03.md` for the subsequent brand direction. The original audit's older font and palette findings are historical. Use Inter and the approved Dyna-Serv brand tokens. Follow `error-message-writing-guide.md` for all feedback. Approved feature contracts govern physical commitments and permissions.

## Dimension review

| Dimension | Source result | Evidence and action |
|---|---|---|
| Readability | Needs work | New pallet forms use `text-sm` and `text-xs` for instructions and item details (`app/(authenticated)/receiving/[wrrId]/receive/pallet/new/PalletContentsForm.tsx:52–78,124–132`). Placement uses `text-sm` for step and help text (`…/place/page.tsx:126,137`). These pages lack their own floor marker. Apply the floor surface and ensure all visible text reaches 16px, including arbitrary and standard Tailwind text classes. The shared CSS only raises `text-label-xs` under a floor marker (`app/globals.css:432–436`). Verify text scaling too. |
| Touch and thumb reach | Needs work | `components/ui/TablePagination.tsx:114–203` uses 44px controls without a floor variant. `app/(authenticated)/inventory/_components/InspectionTab.tsx:394–396` uses 44px actions, and the pallet form uses 48px inputs and 44px removal (`…/PalletContentsForm.tsx:64–68`). Floor controls require 56px and primary actions 64px, full width in the bottom third where applicable. Verify sticky actions do not obscure content or the keyboard. |
| Navigation | Partial | `components/global/ShellNavigation.tsx:689–725` hides navigation on matched scan routes and uses safe-area spacing, accessible names and visible focus. `lib/shell/scan-loop.ts` matches exact route lengths, so nested pallet pages do not match. Verify their shell tier and hide navigation throughout active scan work. Tab labels use truncation (`ShellNavigation.tsx:366–376`); check enlarged text and 375px widths. |
| Keyboard and screen reader | Needs work | `components/ui/Modal.tsx:41–72,107` handles Escape but has no focus entry, containment, restoration or accessible dialog name. Close target is approximately 32px from icon and padding. `InspectionTab.tsx:417–430` also declares a dialog without an accessible name. Add named dialogs with focus management and 56px floor close controls. Review More navigation focus lifecycle (`ShellNavigation.tsx:895–908`). |
| Contrast and color | Verification required | Status labels and icons are present in several flows. Check actual foreground/background pairs in both themes and all interaction states against 4.5:1 normal text and 7:1 time-critical floor text. Generated mobile table labels use `#64748b` and 12px (`app/globals.css:1047–1057`); check floor use and dark surfaces. Check focus rings against adjacent colors. |
| Responsive layout | Partial | `components/ui/MobileTableEnhancer.tsx:13–37` and `app/globals.css:998–1072` convert tables to stacked cards below 640px. Headers are hidden and labels generated in CSS. Verify screen-reader header associations, action labels and row expansion after reflow. Check long item and lot identifiers and zoom without clipping. `MobileDataCard.tsx:34–45` also uses small secondary text and two columns. |
| Workflow clarity | Partial | `components/floor/scan-flow-copy.ts:15–80` provides explicit mismatch reasons, next actions and offline language. Pallet placement identifies the destination, physical attestation and when inventory is saved (`…/place/page.tsx:127–140`). Verify one obvious next action, scanner readiness, progress and explicit server confirmation in each receive, pick, dispatch, transfer and inspection path. Source evidence does not establish end-to-end behavior. |
| Feedback and loading | Needs work | `components/floor/FloorActionButton.tsx:53` renders a spinning pending icon. `components/barcode/MobileQRScanner.tsx:373–377` does likewise. Approved audit requires content-shaped skeletons for visible loading, with accessible status and busy semantics. Preserve scanner input and task context. `WorkflowState.tsx:50–53` already provides a status with skeleton. `Skeleton.tsx:17` uses animation without a local reduced-motion class; verify computed behavior under reduced motion. |
| Forms and recovery | Partial | `PalletContentsForm.tsx:78–94,112–127` supplies combobox semantics and keyboard interaction. Verify accessible name, selection announcement, touch selection and error focus. `…/place/page.tsx:133–138` distinguishes unavailable locations and no eligible locations. Check retry and preserved input after validation, offline, conflict and failed confirmation. |
| Tables and navigation controls | Needs work | `TablePagination.tsx:133–203` has named actions but floor targets are undersized. Verify all controls remain reachable with large text and no sideways page scrolling. Floor operational queues should prioritize task cards with one next action. |
| Motion and performance | Verification required | `ShellNavigation.tsx:368–372,719–721` includes press and reduced-motion classes. Scanner camera initialization and floor action pending need real-device checks for responsiveness and motion preferences. Review every animated state with reduced motion enabled. |

## Workflow coverage

| Surface | Reviewed evidence | Remaining validation |
|---|---|---|
| Receiving and putaway | Receive page, pallet creation and placement, putaway selector, offline scan form | Mixed pallets, label retry, split conservation, expiry review, occupied location, connection loss and duplicate scans |
| Pick and dispatch | Pick/dispatch page source, interactive checklist, offline dispatch form | Wrong lot/location, override, shortfall and final confirmation |
| Inventory and inspection | Inventory page, inspection tab, shared cards and modal | Queue actions, resolution dialog focus, rejection and recovery |
| Transfer | Scan-loop route matching and shared floor contract | Execute/inspect transitions, mismatch and server confirmation |
| Shared shell and office on mobile | Navigation, pagination, table enhancement, workflow states, skeletons | Role-specific navigation, profile and outgoing, dark theme, zoom, keyboard and screen reader |

This is a targeted source review. It does not establish that every route or role passes. Transfer, profile, office/portal routes and all runtime states require further route-level review.

## Priority and acceptance

1. **High** Repair shared dialog semantics and focus, floor text and touch targets, and verify nested scan navigation. Confirm that physical actions only show completion after server acknowledgement.
2. **High** Replace spinner-only loading with contextual skeletons, preserve scanner readiness, and verify offline and failed writes remain visibly distinct from success.
3. **Medium** Validate card semantics, truncation, contrast, dark mode, keyboard focus and reduced motion across shared surfaces.
4. **Verification** Use authorized seeded accounts for Warehouse Staff, Supervisor, Administrator and Organization User. Test 375px and 430px portrait, 768px and 1280px, landscape, large text, keyboard and a screen reader. Capture loaded, loading, empty, error, offline and confirmed states where applicable. Record screenshots and measured contrast. Verify actual scanner behavior on handheld hardware.

No authenticated browser session or device measurements were obtained in this review. No automated test suite was run. The audit remains open until the above checks are recorded. Implementation should follow the owning approved feature tasks and sign-offs.
