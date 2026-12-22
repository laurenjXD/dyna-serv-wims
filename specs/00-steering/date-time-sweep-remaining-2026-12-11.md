# App-wide date/time sweep — remaining work

**Status:** Paused mid-sweep on 2026-12-11. Everything committed so far typechecks clean and the
full suite passes (238 files / 2847 tests). Nothing below is broken — it is simply still formatting
dates in the *viewer's browser locale and timezone* instead of the facility's configured
`timezone` / `dateFormat` / `timeClockFormat`.

Companion document: `settings-page-audit-2026-12-11.md` (findings G1–G3 are why this sweep exists).

---

## 1. What already exists (use these — do not invent new formatters)

### `lib/user-settings/format.ts` — pure, dependency-free

| Function | Use for | Output example |
|---|---|---|
| `formatDate` | numeric date from an **instant** | `2026-03-09` / `09/03/2026` |
| `formatTime` | clock time, honours 12h/24h | `10:45 PM` / `22:45` |
| `formatDateTime` | both | `2026-03-09 10:45 PM` |
| `formatDateMedium` | compact date for tables | `9 Mar 2026` |
| `formatDateLong` | greetings, report headers | `Monday, 9 March 2026` |
| `formatDateKey` | **grouping keys / `<input type="date">` only** — always ISO, never display | `2026-03-09` |
| `formatCalendarDate` | a **calendar date**, not an instant (expiry, manufacture, a date input's value) | `2026-03-09` |
| `formatCalendarDateMedium` | same, month-name form | `9 Mar 2026` |

### `components/global/FormatSettingsProvider.tsx` — client side

```tsx
const { formatDate, formatDateMedium, formatTime, formatCalendarDate } = useFormatSettings();
```

Already mounted in `app/(authenticated)/layout.tsx`, so every client component under
`(authenticated)` can call the hook with no prop threading and no extra query.

### `lib/user-settings/shell-settings.ts` — server side

```ts
const preferences = await getFormatPreferences();   // request-cached; adds no query
formatDateTime(row.createdAt, preferences);
```

---

## 2. The classification rule (this is the part that matters)

Getting this wrong produces a silent off-by-one-day bug, so classify every call site before
converting it:

- **Instant** (a `timestamptz` — `createdAt`, `updatedAt`, `confirmedAt`, `timestamp`,
  `snapshotAt`, `last_sign_in_at`): use `formatDate` / `formatDateMedium` / `formatTime` /
  `formatDateTime`. These resolve the instant **into** the facility zone, which is the point.
- **Calendar date** (a Postgres `date` column — `lots.manufactureDate`, `lots.expiryDate`,
  `wrr.manufactureDate`, `wrr.expiryDate`, and any `YYYY-MM-DD` string out of a date input):
  use `formatCalendarDate` / `formatCalendarDateMedium`. These do **no** timezone math on purpose.
  A lot that expires on 2027-01-01 expires on that date everywhere; running it through a zone
  conversion shifts it to 2026-12-31 for any zone behind the stored value and changes what FEFO
  and the floor read off the screen.
- **Grouping key or "is this today?" comparison** (`toLocaleDateString("en-CA")`): use
  `formatDateKey`, never a display formatter. The output must stay ISO regardless of `dateFormat`
  or the key stops matching.
- **Number formatting** (`qty.toLocaleString()`, `pieces.toLocaleString()`, counts): **leave alone.**
  Most `toLocaleString()` calls in this repo are numbers, not dates.

Column types are in `lib/db/schema/lots.ts` and `lib/db/schema/wrr.ts` — check there when unsure
whether a field is `date` or `timestamp`.

---

## 3. Already converted

Client components (now on `useFormatSettings()`):

- `components/tables/TransactionLedgerTable.tsx`
- `components/tables/OrganizationLedgerTable.tsx`
- `components/tables/ItemsEnrollmentTable.tsx`
- `components/tables/OrganizationsEnrollmentTable.tsx`
- `components/tables/WrrDocumentsTable.tsx`
- `components/global/ShellChrome.tsx`
- `components/dashboard/OperationsDashboard.tsx`
- `components/profile/AccountTab.tsx`
- `components/settings/UserAuditDrawer.tsx`
- `components/reports/ReportsHeader.tsx`
- `app/(authenticated)/receiving/_components/WrrLedgerFilterableTable.tsx`
- `app/(authenticated)/outgoing/_components/OutgoingLedgerClientTable.tsx`
- `app/(authenticated)/pick-lists/_components/PickListsFilterableTable.tsx` (card view only — the
  table cell at ~line 351 is still a raw `toLocaleString()`)
- `app/(authenticated)/billing-pricing/_components/TradingRateCardsTable.tsx`
- `app/(authenticated)/billing-pricing/_components/VmiContractTermsTable.tsx`
- `app/(authenticated)/inventory/_components/StockViewFilterableRegister.tsx`
- `app/(authenticated)/inventory/_components/MultiItemPickListDraft.tsx`
- `app/(authenticated)/master-data/parties/_components/party-detail-actions.tsx`

Three module-level helpers were changed to take the formatter as a parameter rather than being
rewritten as hooks, because they sit outside their component: `formatTimeAgo` (ShellChrome),
`formatDateLabel` (ReportsHeader), `formatStockDate` (MultiItemPickListDraft). Keep that shape if
you touch them.

---

## 4. Remaining — client components

### `app/(authenticated)/inventory/_components/ItemDetailModal.tsx` — 10 sites, the biggest one

This was the next file when work stopped. It needs all four categories, which is why it was left
for a careful pass rather than a scripted one:

| Line | Current | Convert to |
|---|---|---|
| 177 | `new Date(txn.createdAt).toLocaleDateString("en-CA")` — movement grouping key | `formatDateKey` |
| 521 | `itemDetail.createdAt` | `formatDate` |
| 527 | `itemDetail.updatedAt` | `formatDate` |
| 644 | `lot.manufactureDate` | `formatCalendarDate` |
| 647 | `lot.expiryDate` | `formatCalendarDate` |
| 712 | `new Date().toLocaleDateString("en-CA")` — "Today" button sets the filter | `formatDateKey` |
| 716 | same, compared against `movementDateFilter` | `formatDateKey` |
| 874 | `group.dateObj.toLocaleDateString(undefined, {weekday, year, month, day})` | `formatDateLong(value, { weekday: true })` |
| 932 | `new Date(txn.createdAt).toLocaleTimeString(...)` | `formatTime` |
| 1089 | `new Date(txn.createdAt).toLocaleString(undefined, {...})` | `formatDateTime` |

Lines 177 / 712 / 716 must move together — the grouping key and the filter value are compared to
each other, so converting one without the others breaks the "Today" filter. This is the real
bug the sweep is fixing here: at 00:30 Manila a UTC-set browser put the movement on the previous
day and the filter silently matched nothing.

### Other client files still on browser locale

- `app/(authenticated)/inventory/_components/ToPickQueue.tsx` — 4 sites (`deletedAt`, `createdAt`)
- `app/(authenticated)/inventory/_components/StockCountTab.tsx` — 1 (`snapshotAt`)
- `app/(authenticated)/approvals/_components/ApprovalsFilterableTable.tsx` — 1 (`createdAt`)
- `app/(authenticated)/outgoing/_components/PickQueueSection.tsx` — 1 (`createdAt`)
- `app/(authenticated)/outgoing/_components/OutgoingLedgerClientTable.tsx:547` — `deliveryReceiptUploadedAt`
- `app/(authenticated)/pick-lists/_components/PickListsFilterableTable.tsx:351` — table cell
- `app/(authenticated)/documents/_components/DocumentPreviewModal.tsx:413` — `generatedAt`, hardcoded `"en-PH"`
- `app/(authenticated)/migration/_components/MigrationUploadForm.tsx:249` — `batch.createdAt`
- `components/settings/AuditDiffModal.tsx`
- `app/(authenticated)/billing-pricing/_components/TradingMarginSection.tsx`
- `app/(authenticated)/reports/_components/CustomReportBuilderModal.tsx`

---

## 5. Remaining — server components, actions and routes

These cannot use the hook. Use `await getFormatPreferences()` from
`lib/user-settings/shell-settings.ts` and pass it as the second argument.

- `app/(authenticated)/page.tsx:67` — dashboard greeting date → `formatDateLong(…, { weekday: true })`
- `app/(authenticated)/page.tsx:423` — `d.toLocaleDateString("en-US", options)` where `options` is a
  **variable**. Read the surrounding code before converting; it is the one site that does not map
  mechanically.
- `app/(authenticated)/master-data/parties/[partyId]/page.tsx` — lines 172, 180, 308
- `app/(authenticated)/master-data/locations/[locationId]/page.tsx` — lines 190, 354
- `app/(authenticated)/receiving/page.tsx` — lines 127, 404
- `app/(authenticated)/receiving/[wrrId]/page.tsx:220`
- `app/(authenticated)/receiving/[wrrId]/receipt/page.tsx` — lines 132–133, hardcoded `"en-PH"`
- `app/(authenticated)/pick-lists/[pickListId]/receipt/page.tsx` — lines 145, 147, hardcoded `"en-PH"`
- `app/(authenticated)/approvals/[approvalId]/page.tsx` — lines 381, 417
- `app/(authenticated)/transfers/[transferId]/page.tsx`
- `app/(authenticated)/sync/page.tsx`
- `app/(authenticated)/portal/notifications/page.tsx:88`
- `app/(authenticated)/settings/security/actions.ts` — lines 267–268, device-session login times
- `app/(authenticated)/profile/actions.ts:268` — `last_sign_in_at`
- `app/api/pick-lists/[pickListId]/receipt/route.ts:157` — `"DELIVERY DATE"` row in the generated PDF

`app/(authenticated)/billing-pricing/soa/page.tsx:87` is already explicitly `timeZone: "UTC"` on a
`Date.UTC(...)` anchor for a month label. That is deliberate and correct — **leave it.**

Printed documents (the two receipt pages and the PDF route) are the highest-value items on this
list: a receipt handed to a driver should carry the warehouse's date, not whatever zone the server
or the printing browser happened to be in.

---

## 6. Tests still owed

- `lib/user-settings/__tests__/format.test.ts` covers the first six formatters (21 tests). The two
  new calendar helpers — `formatCalendarDate` and `formatCalendarDateMedium` — are **not yet
  covered.** The case worth pinning is the one they exist for: a `date` value of `2027-01-01`
  rendering as 2027-01-01 under every `timezone` setting, including zones behind UTC.
- No test asserts that `formatDateKey` and the "Today" filter in `ItemDetailModal` agree. Worth
  one once that file is converted.

---

## 7. Verification commands

Vitest picks up a stale git worktree under `.claude/` that has its own copy of React, which
produces ~68 bogus failing files. Always exclude it:

```
npx vitest run --exclude '**/.claude/**' --exclude '**/node_modules/**'
npx tsc --noEmit
npx next build
```

Last known-good state at the time of this pause: typecheck clean, 238 files / 2847 tests passing.
