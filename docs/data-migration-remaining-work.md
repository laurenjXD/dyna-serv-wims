# Data Migration & Import Pipeline — Remaining Work

Date: 2026-12-11
Source: `docs/audit-data-migration-pipeline.md` (full findings and evidence)
Scope: the five file-ingestion paths — UBoT VMI migration, Opening Stock import,
CIPL receiving import, DRA release import, bulk material enrollment.

## Governance gate

`specs/24-data-migration-and-seeding/tasks.md` is **Approved**, and
`specs/07-incoming-receiving/tasks.md` is **Approved**. The implementation gate
in `CLAUDE.md` is satisfied for every item below — this is remediation of
already-approved features, not new feature work. No item here requires a spec
amendment except **R14**, which is a documentation correction.

Nothing in this list has been started. The audit changed no code.

---

## Track 1 — Opening Stock import (blocking, do first)

`lib/actions/inventory-migration.ts`,
`app/(authenticated)/inventory/_components/OpeningStockImportModal.tsx`

This path is reachable from Inventory (`StockViewFilterableRegister.tsx:597`)
and is non-functional. Decide its fate before touching anything else: it
overlaps the UBoT migration (Track 2) substantially, so **deleting it is a
legitimate and cheaper outcome**. The tasks below assume it is kept.

| ID | Task | Agent | Done when |
|---|---|---|---|
| R1 | Replace the client-passed resolver with `createPageResolver()` inside `commitOpeningStockMigration`; drop the `resolver` parameter from the signature and from the modal call site. | `backend-builder` → `rbac-rls-reviewer` | The action resolves its own session; no caller passes an authorization object; `rbac-rls-reviewer` reports no application-layer-only gate. |
| R2 | Re-validate every row server-side inside the transaction — resolve `itemId`/`locationId` from the raw code, re-derive `totalQty` from boxes × SPQ, ignore the client's `isValid`. | `backend-builder` | A request carrying a forged `itemId`/`totalQty` is rejected, covered by a test. |
| R3 | Correct every insert to the real schema: `wrr_documents` (`stagedByUserId`, non-null `vendorPartyId`, drop `notes`/`referenceNumber`/`createdById`/`confirmedById`), `wrr_items` (`unitCbm`, drop `committedQty`/`status`), `inventory_transactions` (`transactionNumber`, `performedByUserId`, `flowType`, `fromLocationId`/`toLocationId`). | `backend-builder` → `db-migration-verifier` | The commit runs green against real Postgres, not a mock. |
| R4 | Add `requirePermission` to `parseOpeningStockFile`, move its master-data reads off `defaultDb` onto the RLS pool, and cap file size and row count. | `backend-builder` → `rbac-rls-reviewer` | An unauthorized caller gets a refusal and no item/location data. |
| R5 | Rewrite header detection: reset the column map per candidate row, order narrow labels before broad ones, prefer exact matches, and **remove the fixed-position fallback** (`inventory-migration.ts:175-179`) in favour of the warn-and-stop behaviour `cipl-parser.ts:345-353` uses per `specs/08-.../design.md` §3.2. | `backend-builder` | "Item Description" no longer claims the item-code slot; an unrecognized sheet returns a warning, never guessed columns. |
| R6 | Increment `lot_location_balances.version` on the balance update path. | `backend-builder` → `db-migration-verifier` | Concurrent receiving/picking against the same balance is detected. |
| R7 | Set `lots.ownerPartyId` for VMI rows, or reject VMI rows that carry no owner party. | `backend-builder` | No VMI lot is written without an owner. |
| R8 | Handle ExcelJS object cell values (formula, rich text, hyperlink) and guard `NaN` box counts. | `backend-builder` | A formula-derived quantity imports as its value, not `[object Object]`/`NaN`. |
| R9 | Replace the mocked-DB test file with real-Postgres integration coverage of the commit path. | `test-writer` → `db-migration-verifier` | The suite fails if a column name drifts from the schema again. |

**Note on why this was invisible:** the transaction db is typed `DbLike` with
`any` members (`inventory-migration.ts:31-38`), so `tsc` accepts wrong column
names, and the existing tests mock the database outright. Narrowing that type to
the real Drizzle db type is part of R3 and prevents the whole class of defect.

---

## Track 2 — UBoT VMI migration correctness

`lib/migration/ubot-vmi-adapter.ts`, `lib/actions/data-migration.ts`

| ID | Task | Agent | Done when |
|---|---|---|---|
| R10 | Fix `excelDate`: drop `cellDates: true` and convert from the raw Excel serial, reusing the `isoDateFrom` approach documented in `cipl-parser.ts:35-71`. | `backend-builder` | A workbook parsed on a UTC+8 host yields the dates the worksheet displays; covered by a timezone-pinned test. **This currently corrupts VMI rate selection, so treat it as the highest-value fix in this track.** |
| R11 | Raise a blocking `MigrationIssue` whenever a required sheet is present but `tabularRows` yields zero rows (renamed or missing header). | `backend-builder` | A reworded `Location Matrix` header is rejected at staging instead of committing an empty opening stock as a success. |
| R12 | Move every commit-time `throw` into the staging validator as a blocking issue: integer quantity, item-code length, 3-letter currency, one currency per party, no pre-existing `vmi_contract_terms`, safe charge-type mapping. | `backend-builder` | No batch can reach `approved` and then be permanently uncommittable. |
| R13 | Validate `openingDate` (ISO date, server-side) instead of defaulting a hardcoded literal in two places; rebuild `sourcePath` server-side from the batch id rather than trusting the form field. | `backend-builder` → `rbac-rls-reviewer` | An invalid opening date is refused at staging, not at `new Date()` during commit. |
| R14 | Match parties/items/locations case-insensitively at commit, and make the generated `MIG-…` party code collision-safe. | `backend-builder` | A casing difference reuses the existing party instead of creating a duplicate. |
| R15 | Chunk the commit loop (staging already chunks at 250) and clean up the retained storage object on the duplicate-hash rejection path. | `backend-builder` | A large workbook commits without exhausting the serverless budget; no orphaned objects in `migration-source-files`. |
| R16 | Write `lib/actions/__tests__/data-migration.test.ts` — 635 lines across nine tables are currently uncovered — and verify the commit against real Postgres. | `test-writer` → `db-migration-verifier` | Stage → approve → commit is covered end to end. |
| R17 | Extend `ubot-vmi-adapter.test.ts` for the untested branches: renamed headers, timezone dates, fractional quantities, currency validation, `Racking ID` fallback, RCV synthesis. | `test-writer` | Each branch above has a failing-first test. |

---

## Track 3 — Shared parser hardening (CIPL + DRA)

`lib/parsers/cipl-parser.ts`, `lib/parsers/dra-parser.ts`

These two parsers have diverged on behaviour that should be identical. Extract
shared helpers rather than patching each twice.

| ID | Task | Agent | Done when |
|---|---|---|---|
| R18 | One shared numeric helper: strip thousands separators, reject non-finite and negative values, and emit a `Row N: … is not a number` warning. CIPL currently drops `"1,200"` silently; DRA handles it correctly. | `backend-builder` | A comma-formatted quantity imports; an unparseable one warns instead of vanishing. |
| R19 | Anchor the summary/footer row filter to the first non-empty cell, as `dra-parser.ts:124-126` does, instead of testing the whole joined row for `"total"`. | `backend-builder` | A line reading "TOTAL STATION SENSOR" is no longer discarded. |
| R20 | Align the header-scan window (CIPL 30 rows vs DRA 50) and give CIPL the multi-sheet handling DRA already exposes — currently CIPL reads one worksheet and loses the rest with no notice. | `backend-builder` | A two-sheet CIPL (invoice + packing list) imports every line, or tells the operator which sheet it used. |
| R21 | Flag unparseable date text (`"N/A"`, `"TBA"`) reaching the WRR form rather than passing it through as a date value. | `backend-builder` | The operator sees the field needs correcting. |

---

## Track 4 — Upload gate and messaging

`lib/receiving/cipl-upload.ts`,
`app/(authenticated)/master-data/items/_bulk-actions.ts`

| ID | Task | Agent | Done when |
|---|---|---|---|
| R22 | Validate extension alongside declared MIME in `validateCiplFile`, per `specs/04-services-and-infrastructure/design.md` §10.3. The parser dispatches on extension while the gate checks only MIME, so the two can disagree. | `backend-builder` | A `.csv` declared as `application/pdf` is refused at the gate. |
| R23 | Rewrite the rejection message — it reads "Only PDF, PNG, or JPEG files are accepted." directly above an allow-list that also permits xlsx, xls and csv. Follow `specs/00-steering/error-message-writing-guide.md`. | `frontend-builder` → `design-system-auditor` | The message names the formats actually accepted and gives the next useful action. |
| R24 | Give image CIPLs (PNG/JPEG — accepted for storage, rejected by the parser) a warning-and-manual-entry path instead of a hard "Unsupported file format .png" error. | `backend-builder` + `frontend-builder` | A photographed CIPL stores successfully and directs the operator to manual entry. |
| R25 | Add file-size and row-count limits to `importMaterialsAction` and `parseOpeningStockFile`; both are currently unbounded, while CIPL and DRA cap at 10 MB and the UBoT route at 50 MB. | `backend-builder` | An oversized upload is refused before it is buffered. |
| R26 | Chunk the single unbounded `insert().values([...])` in `importMaterialsAction`, make its duplicate-code check case-insensitive, validate code length against the 100-character canonical limit, and wrap the transaction so a DB error returns a message instead of crashing the action. | `backend-builder` | A large material file imports; a too-long code is reported per row, not as an unhandled error. |

---

## Track 5 — Dependency and coverage debt

| ID | Task | Agent | Done when |
|---|---|---|---|
| R27 | Replace `xlsx@0.18.5`. It is the newest npm-published SheetJS and carries CVE-2023-30533 (prototype pollution, fixed 0.19.3) and CVE-2024-22363 (ReDoS, fixed 0.20.2); fixed builds ship only from `cdn.sheetjs.com`. Four of the five paths feed untrusted uploads into it. Either pin the CDN tarball or migrate to ExcelJS, which `inventory-migration.ts` already uses. | `build-doctor` | `npm audit` is clean for this package and all parser tests still pass. |
| R28 | Add an end-to-end import journey to `e2e/` — the directory currently holds auth, RBAC and floor-UI specs only, with no import or migration coverage. | `test-writer` | At least the UBoT stage → approve → commit journey runs in Playwright. |
| R29 | Run both migration paths through `db-migration-verifier` against real Postgres. Per `CLAUDE.md` this is required before sign-off on anything DB-touching; neither path has had it. | `db-migration-verifier` | A written verification result exists for each path. |

---

## Suggested sequence

1. **Decide Track 1's fate** (keep or delete). Everything else in Track 1 depends on that call.
2. **R27** — the dependency swap touches every parser, so land it before the parser refactors.
3. **R10** — silently corrupts billing rates today; cheap and self-contained.
4. **R1–R5** — the security and correctness core of Track 1.
5. **R11, R12** — stop bad workbooks reaching `approved`.
6. **Track 3** as one refactor, then **Track 4**.
7. **R9, R16, R17, R28, R29** — lock the behaviour in before closing out.

## Open questions for the Product Owner

- Is the Opening Stock import still wanted now that the UBoT migration covers
  opening balances, or should it be removed? (Blocks all of Track 1.)
- Should an image-only CIPL (phone photo) be a supported receiving input, or
  refused outright? (Decides R24.)
- Is a non-UBoT migration profile expected? Several adapter assumptions are
  hardcoded to `ubot-vmi-v1` and to the `2026-10-09` opening date.
