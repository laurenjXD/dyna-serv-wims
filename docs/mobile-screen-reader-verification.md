# Mobile screen-reader verification

## Automated evidence

Run `npm exec -- playwright test --config playwright.mobile-audit.config.ts screen-reader.spec.ts`.

The synthetic fixture uses shared application components with sample records. Four axe checks cover WCAG 2.0/2.1 A and AA rules at 375px and 430px in light and dark themes. Each checks the queue, scan form, mismatch dialog, confirmed scan, and confirmation dialog. A Chromium accessibility-tree test checks the polite status region, confirmation text, named dialog, keyboard focus and return, progress values, and location suggestions.

Dark floor headings, body text and outlined buttons originally failed contrast checks. Floor-specific dark text tokens and outlined action colors in `app/globals.css` address those findings. All four axe tests and the accessibility-tree test passed after the change.

Visual review also found low contrast on disabled primary actions in dark mode. The floor action styling now uses a dark disabled surface with a legible foreground. A rendered contrast check covers that state. The synthetic example is shown in `docs/mobile-audit-evidence/receiving-375-dark.png`.

Windows accessibility inspection could not capture the dedicated Chromium window. No Narrator speech was verified on this host.

## Device verification still required

Automation cannot establish what TalkBack or VoiceOver speaks, how gestures behave, or whether scanner hardware submits correctly. Test with an authorized test environment and synthetic records before release.

1. On Android enable TalkBack, or on iOS enable VoiceOver. Open the authenticated app at handheld size. Navigate the work queue by swiping and confirm each action has a meaningful name and a logical order.
2. Open receiving. Confirm the scan field, current item, quantity and progress are understandable. Scan an incorrect label and verify the dialog title, reason and next action are spoken. Dismiss it and verify focus returns to scanning.
3. Scan a valid label. Confirm the status is announced once, with the correct record and progress. Test the location picker and disabled suggestions with touch exploration and keyboard input where available.
4. Repeat for picking, dispatch, transfer and inspection with authorized test accounts. Check confirmation, offline and reconnect announcements. Only perform physical commitments against disposable test data.
5. Record device, OS, screen-reader version, role, workflow, observed speech and pass/fail. Report unexpected focus jumps or missing announcements with reproduction steps.

No physical screen-reader session was completed by the automated tests. Device sign-off remains open.
