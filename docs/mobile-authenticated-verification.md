# Authenticated mobile verification

The Playwright suite opens real application routes with independent sign-ins. It checks staff receiving, pallet entry, pick review, dispatch, transfer execution and inspection, plus supervisor, administrator and organization views at 375 × 667, 430 × 932, 768 × 1024 and 1280 × 800. It checks headings, horizontal overflow and scan navigation visibility. It does not submit scans, approvals or physical commitments.

## Prepare an isolated environment

1. Start the app on a local HTTP origin connected exclusively to a disposable Supabase/Postgres test stack with the project migrations and seed data. Confirm the backend is isolated before enabling the suite. Never point the local app at production.
2. Create separate disposable active accounts with the expected capabilities. Staff needs `receiving.view`, `receiving.scan`, `pick_list.read`, `pick_list.execute`, `dispatch.execute`, `transfer.execute` and `inspection.perform`. Supervisor needs `pick_list.read` for the inventory hub, administrator needs `users.read` for team access, and the organization account needs an active organization assignment. Use newly created test accounts because sign-in creates sessions and can update legacy avatar metadata.
3. Seed a receiving-in-progress WRR with an outstanding eligible item and no legacy scans. Seed an allocated pick list for review, a picked list for dispatch, an in-progress transfer for execution and an inspection-eligible transfer. Grant staff access to those records.
4. Set the following variables in the test process using your secret manager. Keep credentials out of source control and logs.

| Variable | Value |
| --- | --- |
| `MOBILE_E2E_ISOLATED` | `1` after confirming isolation |
| `MOBILE_E2E_BASE_URL` | Local HTTP origin, such as `http://127.0.0.1:4190` |
| `MOBILE_E2E_STAFF_EMAIL`, `MOBILE_E2E_STAFF_PASSWORD` | Disposable staff account |
| `MOBILE_E2E_SUPERVISOR_EMAIL`, `MOBILE_E2E_SUPERVISOR_PASSWORD` | Disposable supervisor account |
| `MOBILE_E2E_ADMIN_EMAIL`, `MOBILE_E2E_ADMIN_PASSWORD` | Disposable administrator account |
| `MOBILE_E2E_ORG_EMAIL`, `MOBILE_E2E_ORG_PASSWORD` | Disposable organization account |
| `MOBILE_E2E_WRR_ID`, `MOBILE_E2E_PICK_ID`, `MOBILE_E2E_DISPATCH_ID` | Seeded record UUIDs |
| `MOBILE_E2E_EXECUTE_TRANSFER_ID`, `MOBILE_E2E_INSPECT_TRANSFER_ID` | Seeded transfer UUIDs |

Run `npm exec -- playwright test --config playwright.authenticated-mobile.config.ts` while the local app is running. The configuration fails closed if required inputs are absent or the origin is not local. The isolation flag is an operator assertion and cannot verify the app's database connection. Browser traces, screenshots and videos are disabled for this suite to avoid capturing sensitive data.

## Remaining verification

Use a separate disposable fixture and the project's approved physical workflow procedures to test scan submission, duplicate scans, authorization, offline recovery and server-confirmed commitments. This read-only route suite cannot establish transaction correctness or replace physical handheld and screen-reader checks. Record device, OS, assistive technology, role, route, result and defects in the verification record. A skipped or unexecuted suite does not count as authenticated verification.
