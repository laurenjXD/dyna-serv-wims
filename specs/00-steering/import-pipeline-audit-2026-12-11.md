# Import Pipeline Audit — CIPL (WRR) and DRA (Pick Lists tab)

Status: Audit — **A1–A12 and B1 closed 2026-12-11**; B2–B4 open (two are
watch-only, one is a one-line deletion)
Date: 2026-12-11
Scope: `lib/parsers/cipl-parser.ts`, `lib/parsers/dra-parser.ts`, `lib/parsers/item-matcher.ts`,
`lib/receiving/cipl-upload.ts`, `lib/actions/receiving.ts` (`uploadAndParseCiplDocument`),
`app/(authenticated)/inventory/_actions.ts` (`parseDraDocumentAction`),
`CiPlImportModal.tsx`, `wrr-new-form.tsx`, `wrr-line-items.tsx`,
`DraImportReview.tsx`, `DraImportModal.tsx`, `MultiItemPickListDraft.tsx`.

## Summary

The two pipelines were built to different standards. The **DRA import** (spec `08`
§3.2, implemented 2026-11-04) is specced, gated, header-driven, SPQ-reconciled, and
tested (59 tests). The **CIPL import** was never reconciled with its own design
document, has **no authorization check at all**, and its PDF path **cannot work**
against the installed `pdf-parse` v2.

Several defects in the CIPL path are the exact failure modes the DRA parser was
written to avoid — the DRA work encodes the fixes, the CIPL code predates them and
never received them.

---

## A. CIPL → WRR (`/receiving/new`)

### A1. `uploadAndParseCiplDocument` has no authorization check — BLOCKER ✅ FIXED 2026-12-11

`lib/actions/receiving.ts:1465`. The file is `"use server"`, so every export is a
POST endpoint. This action calls neither `requirePermission` nor
`getAuthenticatedSession`. Compare the sibling `uploadCiplFile`
(`lib/actions/receiving.ts:758`), which gates on `receiving.confirm` and documents
why.

This breaks `specs/07-incoming-receiving/design.md` §4's mandatory command sequence
(`session → capability/scope → input/schema → …`) and `specs/02-rbac-roles`
design §6.3's RLS-transaction rule.

Compounding factors in the same function:

- `wrrId` is a **client-generated** value (`wrr-new-form.tsx:72`,
  `crypto.randomUUID()` in the browser) and is interpolated into the storage object
  path with no validation — `buildCiplObjectPath` sanitizes only the *filename*
  (`lib/receiving/cipl-upload.ts:56`). Any string, including `../`, reaches the path.
- The write uses `upsert: true` (`:1493`), where `uploadCiplFile` deliberately uses
  `upsert: false` — so an existing object can be overwritten.
- `getStorageClient()` is the service-role client, so the bucket's own INSERT policy
  from `0030_cipl_documents_storage.sql` is not the backstop it was designed to be.

Net effect: an unauthenticated POST can write and overwrite arbitrary paths in the
private `cipl-documents` bucket.

**Resolution (2026-12-11):** the action now gates on `receiving.confirm` via
`createPageResolver()` before touching the file, matches `wrrId` against
`WRR_ID_PATTERN` (UUID) before it can reach the object path, and writes with
`upsert: false`. Covered by `lib/actions/__tests__/cipl-import-action.test.ts`
(6 tests: capability gate, unauthenticated caller, four malformed-`wrrId` shapes
including traversal and embedded separators, path-prefix and `upsert` assertions,
and the pre-parse file validation path).

### A2. CIPL PDF parsing is dead on arrival — BLOCKER ✅ FIXED 2026-12-11

`lib/parsers/cipl-parser.ts:484-486` uses the **v1** `pdf-parse` call shape:

```ts
const pdfParseMod = await import("pdf-parse");
const pdfParse = pdfParseMod.default || (pdfParseMod as callable);
const pdfData = await pdfParse(buffer);
```

The installed package is `pdf-parse@2.4.5`, whose exports are
`{ PDFParse, Table, Line, … }` with **`default === undefined`** and no callable
module. So `pdfParse(buffer)` throws `TypeError: pdfParse is not a function`, caught
at `:534`, surfacing as "Failed to parse PDF file: …".

Every PDF CIPL upload fails, while the modal advertises PDF support
(`CiPlImportModal.tsx:202`, `:222`) and `validateCiplFile` accepts `application/pdf`.
The DRA parser on the same package uses the correct v2 API
(`dra-parser.ts:215`, `new PDFParse(...)`, with `destroy()` in `finally`) — the fix
is to mirror it.

The cipl-parser test file had three tests, none for PDF
(`lib/parsers/__tests__/cipl-parser.test.ts`), which is why this went unnoticed.
The matching DRA task was signed off with explicit PDF coverage.

**Resolution (2026-12-11):** `parseCiplPdf` now constructs `new PDFParse({ data })`
and calls `getText({ cellSeparator, pageJoiner })`, releasing the parser in a
`finally` on both paths — the same contract as `dra-parser.ts`. A text-free PDF now
returns a "may be a scanned image" warning instead of zero rows with no explanation,
and a read failure returns a fixed operator-facing message instead of echoing the
parser's internal error. Line extraction itself is unchanged. Covered by three new
tests in `cipl-parser.test.ts` that mock the `PDFParse` class, so the v1 call shape
cannot come back.

### A3. Excel dates are read as serial numbers — HIGH ✅ FIXED 2026-12-11

`XLSX.read(buffer, { type: "buffer" })` (`:68`) is called **without `cellDates: true`**,
so date cells arrive as numbers. The code at `:425` and `:433` tests
`"toISOString" in d` — a branch that can never be taken — and the `else` falls through
to `String(d)`, writing `"45678"` into `mfgDate` / `expiryDate`.

Those strings go into the modal's MFD field, then into `wrr-line-items`
`manufactureDate` / `expiryDate`. Given the expiry policy work
(`evaluateExpiry`, `expiry_acknowledgements`), a garbage expiry date on a received
lot is not cosmetic.

**Resolution (2026-12-11):** a new `isoDateFrom()` converts the serial to
`YYYY-MM-DD` with exact epoch arithmetic (1899-12-30, the ≥ 61 convention) and
still passes free-form text through for operator correction.

Note for anyone revisiting this: the obvious fix, `cellDates: true`, is
**deliberately not used** and the reason is recorded at the call site. SheetJS
builds those `Date` objects by subtracting the host timezone offset and rounding —
measured on this UTC+8 machine, a cell showing 2026-08-05 came back as
`2026-08-04T15:59:17Z`, a silent one-day shift for every warehouse outside UTC.
The raw serial is exact, so it is converted directly. Covered by two tests
(a date-formatted cell and a bare serial).

### A4. SPQ columns are captured as carton counts — HIGH ✅ FIXED 2026-12-11

The column classifier is one `else if` chain, so the first branch wins. The
package-count branch (`:256-272`) tests `val.includes("ctn")` and `val.includes("pkg")`
and sits **before** the SPQ branch (`:273-287`). So:

| Header | Mapped to | Should be |
|---|---|---|
| `PCS/CTN` | `noOfPackages` | `spq` |
| `Units/CTN` | `noOfPackages` | `spq` |
| `No of CTN` | `noOfPackages` | `noOfPackages` ✓ |
| `Standard Pkg` | `noOfPackages` | `spq` |

Consequence at `:404`: the `expectedQty = packageCount * spq` derivation can never
fire for those layouts (SPQ is unmapped), so total units stay unresolved — or worse,
a pack size is displayed as a carton count.

`dra-parser.ts:63` carries the comment "Pack size precedes carton count" and orders
`spq` **before** `packageCount` (`:67` vs `:69`) precisely because of this. The fix
already exists next door.

**Resolution (2026-12-11):** the SPQ branch now precedes the package-count branch
in the classifier chain, with the reason recorded inline. Covered by four tests
(`PCS/CTN` + `No. of CTN` together, plus `Standard Pkg`, `Units/CTN` and
`Pcs per Carton` against a `Box Count` column).

### A5. Unknown headers fall back to fixed column positions — HIGH ✅ FIXED 2026-12-11

`cipl-parser.ts:354-360`: when no header row scores, it assigns
`itemCode = column 1`, `expectedQty = column 6`, `uom = column 7` and emits only a
warning. Arbitrary columns of an unrecognized spreadsheet are then presented to the
operator as extracted item codes and quantities.

`specs/08…/design.md` §3.2 states the opposite rule for DRA: *"Unknown headers do not
default to arbitrary code/quantity positions."* `dra-parser.ts:199` instead returns a
warning and **zero rows**, and the review surface exposes an explicit column mapper.

**Resolution (2026-12-11):** the fallback is removed. An unrecognized layout now
returns zero rows and a warning naming the next action (upload a CIPL with column
headers, or enter the lines manually). The production `.xls` sample still parses
all 30 rows with no warnings, so this did not cost any real-document coverage.

A related mis-mapping surfaced while checking that sample, **also fixed
2026-12-11**: its `itemCode` resolved to a line-number column, so rows carried
`itemCode: "1"`, `"2"`, `"3"` alongside the correct `customerItemCode`. The
production CIPL heads its index column "Item" and its real supplier code
"UBoT P/N", and `val === "item"` claimed the item-code slot first. Index headers
("item", "no.", "#", "s/n", "line", "seq") are now matched to a `lineNo` field
ahead of the item-code test, and that column is promoted to `itemCode` only when
the table has no real code column — so both layouts work. The production sample
now yields `itemCode: "AP01000102"`, asserted in its test.

### A6. Box-vs-unit quantity is never reconciled — HIGH ✅ FIXED 2026-12-11

The parser defaults `uom` to `"BOX"` (`:409`) and copies the quantity column through
unchanged. `wrr-line-items.tsx:118` then **overwrites** the document UOM with the
enrolled item's UOM whenever an item matched, and recomputes
`cartonQty = exactCartonCount(expectedQty, spq)`. A CIPL whose quantity column is
cartons is therefore loaded as base units, silently, with the only contrary signal
(the document's own UOM) discarded.

`dra-parser.ts:133-136` guards this explicitly (`quantityUsesBoxes`), and
`DraImportReview.tsx:264` gives the operator a Boxes/Base-units selector plus an SPQ
mismatch confirmation (`:156-165`). The CIPL modal has neither; it shows no SPQ and
no package-count column at all.

**Resolution (2026-12-11):** three changes, parser then UI.

In the parser: the `"BOX"` default is gone — a row with no UOM column now reports
no UOM instead of claiming to be in cartons — and the
`expectedQty = packageCount × spq` derivation is skipped when the document's UOM is
a carton unit, the guard `dra-parser.ts:133-136` already applies. A new exported
`isCartonUom()` is the single predicate for "this UOM names a container, not a base
unit".

In the review modal: each row now carries an explicit quantity, a Counted In
selector (Base units / Cartons), and an SPQ, and shows the resolved
`N units / N cartons` beside them. The selector is seeded from the document's UOM
rather than assumed, the enrolled pack size is adopted when an item is selected,
and a row whose quantity cannot be resolved blocks Apply with a status message
naming what to set. Where the document's own quantity, carton count and SPQ
disagree — or its SPQ differs from the enrolled one — the row shows the conflict
instead of silently picking one.

The modal emits `expectedQty` as a base-unit total in every case, so the WRR line
can no longer receive a carton count as a piece count. Covered by
`app/(authenticated)/receiving/_components/__tests__/CiPlImportModal.test.tsx`
(7 tests) and three parser tests.

### A7. The parsed package count is dropped between modal and form — MEDIUM ✅ FIXED 2026-12-11

`ImportedWrrLine` declares `packageCount?: string` (`wrr-line-items.tsx:31`) and
`wrr-line-items.tsx:113` prefers it when computing `cartonQty`. But the modal's
`ImportedCiplLine` (`CiPlImportModal.tsx:10-22`) has no such field and `handleApply`
(`:174-186`) never sends one — so the branch is permanently dead and the authoritative
carton count parsed from the CIPL is thrown away.

**Resolution (2026-12-11):** `ImportedCiplLine` now declares `packageCount`, and
`handleApply` sends the carton count resolved in A6 — the document's own count when
the quantity is in cartons, otherwise the base-unit total divided by SPQ where it
divides evenly. `wrr-line-items.tsx:113`'s existing branch now receives a value.

### A8. The uploaded file is orphaned — MEDIUM ✅ FIXED 2026-12-11

`uploadAndParseCiplDocument` returns `path`, and `CiPlImportModal.handleFileSelect`
(`:79-87`) ignores it. Nothing writes `wrr_documents.ciplFileUrl`. The object is
stored under a WRR id that, at upload time, belongs to no row and may never be
submitted — so the bucket accumulates unreferenced files and the WRR has no link back
to the document it was parsed from. There is also no `audit_log` entry for an import
that populates a receiving document.

**Resolution (2026-12-11):** the path now travels modal → `onApply` → a hidden
field on the staging form → `createWrr`, which writes it to
`wrr_documents.ciplFileUrl` in the same insert that creates the header. Because
the path is client-supplied and the WRR detail page later signs it for download,
`validateCreateWrr` confines it to this WRR's own `cipl/{wrr_id}/` prefix —
without that check a caller could point a WRR it owns at any object in the private
bucket and read another organization's document through the signed-URL route.

`createWrr` then writes one `audit_log` row (`wrr_imported_from_cipl` on
`wrr_documents`) naming the actor, the object path, the invoice reference and the
line count. It is written outside the RLS transaction deliberately: `audit_log`
has FORCE RLS and its only `INSERT` policy for `authenticated` is `0039`'s
trading-price-override one, so the transaction-bound client cannot write there.
That is the path `receiving-discrepancies.ts` and `trading-pricing.ts` already
take. A failed audit write is logged, not returned — the WRR is already committed
and a returned error would invite a retry into a duplicate.

On the orphan question this finding left open ("not written until submit, or
reclaimable — decide which"): **reclaimable**, recorded in `07` §5.1b. Every object
is written under `cipl/{wrr_id}/`, so one whose `wrr_id` segment matches no
`wrr_documents` row is unreferenced by construction and can be swept. Deferring the
upload to submit was considered and not taken — the parse needs the bytes on the
server anyway, and holding a 10 MB workbook in the browser across the staging
session to re-send it at submit costs more than the sweep. No sweep job is
scheduled yet; that is housekeeping, not correctness.

Covered by `lib/actions/__tests__/cipl-import-link.test.ts` (6 tests: the
`ciplFileUrl` write, the audit row's contents, no audit row for a keyed-in WRR,
and three refused path shapes — another WRR's prefix, a traversal segment, another
bucket's object), two new tests in `cipl-import-action.test.ts` for the returned
path and the null-path fallback, and two in `CiPlImportModal.test.tsx` for the
hand-off to the form.

**A8a — the bucket rejected every spreadsheet CIPL.** Found by the
`rbac-rls-reviewer` pass on this change, not in the original audit, and it made
A8 inert for the common case. `0030` created `cipl-documents` with
`allowed_mime_types = ['application/pdf','image/png','image/jpeg']` while the
parser reads `.xlsx`/`.xls`/`.csv` as well — the production sample in
`test-samples/` is an `.xls`. Storage therefore refused the upload, and
`uploadAndParseCiplDocument` swallowed the rejection without logging: the parse
still returned, so the operator saw a successful import while nothing was stored,
`cipl_file_url` stayed null and no audit row was written. Fixed by
`0094_cipl_documents_bucket_spreadsheet_types.sql`, which adds the three
spreadsheet/CSV types and changes nothing else about the bucket or `0030`'s two
policies; the swallowed storage error is now logged server-side with the WRR id
and the declared content type.

**A8b — `ciplFileUrl` is an object path, not a URL.** `CiplDocumentsTable.tsx`
assigned it to `link.href` and to the preview/download URLs. That code was dead
while nothing wrote the column; A8 makes it live, and it would have produced a
broken same-origin link and published the private object path into the DOM. Its
share, download and preview actions now route to `/receiving/{id}`, which mints
the signed URL behind its own `receiving.view` gate (`getCiplSignedUrl`); the
"Uploaded Document" badge, which only tests presence, is unchanged.

**Not fixed here, raised by the same review and worth their own work** — none is
introduced by this change, and each predates it:

- `0030`'s storage policies are capability-level only: `cipl_documents_select`
  grants read of **every** object in the bucket to any holder of
  `receiving.view`, and `cipl_documents_insert` lets any holder of
  `receiving.confirm` write into another WRR's prefix. `0030`'s own header admits
  this. Today the role seed keeps parties out (`party_user` has no
  `receiving.view`), so the protection is the role model rather than the policy —
  and the day `receiving.view` reaches a party role, or a portal surface reuses
  `getCiplSignedUrl`, it is gone. A per-WRR predicate on the object's `wrr_id`
  path segment is the fix.
- `getCiplSignedUrl` takes a caller-supplied `objectPath` and checks only
  `receiving.view`; the detail page binds it from the loaded row, but that is the
  caller's discipline, not an enforced constraint. Taking a `wrr_id` and resolving
  the path server-side would close it.
- `app/(authenticated)/receiving/[wrrId]/page.tsx` reads the WRR through the plain
  `db` client, so `wrr_documents_select_party` (`0008`) never evaluates on that
  path — a correct policy routed around.
- The `wrr_imported_from_cipl` audit write uses the owner client outside RLS, as
  `receiving-discrepancies.ts` and `trading-pricing.ts` do. `0093` shows the
  better shape for a new writer: move the write inside `withRlsTransaction` and
  add a narrow `audit_log` INSERT policy for this action. Not done here because it
  is a migration and a transactionality change beyond closing A8, and because a
  policy would be inert while the write stays on the owner connection. The
  current write is best-effort — a failure is logged, not returned.
- `0094` is verified as SQL — `db-migration-verifier` applied the whole chain on
  real PostgreSQL 16.14 in the hosted-shape harness and confirmed it is clean,
  idempotent, and touches nothing but the one bucket row, with `0030`'s policies
  byte-identical afterwards. It is **not** verified end to end: Storage enforces
  `allowed_mime_types` in its API rather than in a database constraint, and a
  plain Postgres harness has no `storage` schema (the repo's `local-stub.sql`
  stands in), so one real `.xls` upload against a Supabase project is still owed
  before the A8a claim holds. See `import-pipeline-remaining-work.md`.

### A9. Validation gaps — MEDIUM / LOW ✅ FIXED 2026-12-11

- `validateCiplFile` checks only the **client-declared** MIME type, while
  `parseCiplDocument` dispatches on the **file extension** (`:39`). A `.pdf` file
  declared `text/csv` passes validation and is routed to the PDF parser. (The DRA
  action validates the extension — `_actions.ts:92`.)
- Its rejection message is wrong: *"Only PDF, PNG, or JPEG files are accepted"*
  (`cipl-upload.ts:45`) when xlsx/xls/csv are also accepted — and that is the message
  a user with a `.csv` that the browser types as `""` will see. Contrary to
  `error-message-writing-guide.md`.
- Non-numeric quantities (`"1,200"`) become `NaN` → `expectedQty: undefined`, with
  **no warning** (`:395`). `dra-parser.ts:111-117` emits a per-row warning naming the
  source row.
- The summary-row filter (`:378-386`) drops any row where *any* cell contains
  `"total"`, `"page "`, etc. A legitimate description such as "TOTAL MIX CAP" is
  silently discarded. `dra-parser.ts:124-126` anchors the same test to the first
  populated cell.

**Resolution (2026-12-11):** all four, one per bullet.

`validateCiplFile` now takes the file's **name** and tests the extension — the
same signal `parseCiplDocument` dispatches on, as `_actions.ts:92` does for DRA.
Because the two call sites accept different things, there are two sets: `parse`
(`.xlsx`, `.xls`, `.csv`, `.pdf`) for the import action, and `attach`
(plus `.png`, `.jpg`, `.jpeg`) for `uploadCiplFile`, which only stores a reference
copy and should still take a photographed CIPL — that set matches the bucket's own
allowed types (`04` §10.1, `0030`). The rejection message names what is actually
accepted: *"This file format is not supported. Choose an Excel (.xlsx or .xls),
CSV, or searchable PDF file."* — the DRA action's wording, so the two imports say
the same thing for the same reason.

Quantity, carton count, SPQ and CBM now go through one `numberFrom()` that strips
thousands separators first (as `dra-parser.ts` does, so `"1,200"` reads as 1200)
and, when the cell still is not a number, pushes `Row N: <field> is not a number.
Correct this quantity in the import review.` — the per-row shape
`dra-parser.ts:111-117` uses, naming the source row so the review surface can point
at it. The `!isNaN` guards further down became dead and are gone.

The summary-row test is extracted into `isSummaryRow()` and anchored to the first
populated cell, matching `dra-parser.ts:124-126`. A row headed `Total` is still
dropped; a line whose description reads "TOTAL MIX CAP" is kept.

Covered by three new tests in `cipl-parser.test.ts` (unreadable quantity warns and
leaves the field unset; `"1,200"` reads as 1200 with no warning; the "TOTAL MIX
CAP" line survives while the real summary row does not), a rewritten
`validateCiplFile` block in `cipl-upload.test.ts` (extension not MIME, the two
format sets, and the message naming `.xlsx`/CSV/PDF), and one in
`cipl-import-action.test.ts` asserting validation and dispatch now agree.

### A10. Auto-populating on medium confidence — MEDIUM ✅ FIXED 2026-12-11

`CiPlImportModal.tsx:109` auto-selects the catalog item when confidence is `high`
**or `medium`**, i.e. any score ≥ 65 — which includes Levenshtein fuzzy hits (81–85)
and pure description-overlap hits (up to 75, `item-matcher.ts:283`). The row is
labelled "Suggested", but `itemId` is already committed and Apply is enabled.

`DraImportReview.tsx:44-46` takes the opposite stance, with the rule stated in a
comment: *"A fuzzy or description match is a suggestion, never an automatic
identity"* — it requires score ≥ 95, a non-`name` matched field, **and** a unique
top-scorer.

**Resolution (2026-12-11):** the rule is extracted into one exported predicate,
`isAutomaticIdentity` (`lib/parsers/item-matcher.ts`), and both review surfaces now
call it — `DraImportReview` had the rule inline, `CiPlImportModal` had none, and a
shared predicate is what keeps them from drifting apart a second time. Anything
weaker renders as an unselected suggestion the operator must confirm; Apply stays
blocked while a row has no item.

This also closes the `item-matcher.ts` caveat in §C. The uniqueness condition lives
in the predicate rather than in each caller precisely because `evaluateItem`
returns 100 on its first exact field hit without looking for a second: two catalog
rows carrying the same code both score 100, so requiring a single top-scorer turns
that silent pick back into a choice.

Covered by six new tests in `item-matcher.test.ts` (unique exact and canonical hits
accepted; fuzzy, description-only, tied-duplicate and no-match refused) and four in
`CiPlImportModal.test.tsx` (an exact unique hit still auto-populates; a fuzzy hit
leaves the row unmapped and blocks Apply; a description-only hit leaves it unmapped;
duplicate catalog codes auto-populate neither).

### A11. The feature contradicts its own approved design — PROCESS ✅ RECONCILED 2026-12-11

- `specs/07-incoming-receiving/design.md:127` still reads: *"The CIPL file is an
  external reference; it is stored privately and is not machine-parsed in v1.
  Structured CIPL parsing is not in scope."*
- `specs/07-incoming-receiving/tasks.md:39` records the 2026-08-28 amendment adopting
  parsing and claims design.md §5 was updated. It was not.
- `tasks.md:40` — *"Implement `lib/parsers/cipl-parser.ts` … with unit tests for Excel
  & PDF parsing"* — is still **unchecked**, while both files are shipped and routed.

Per CLAUDE.md's gate, this code was written against an unamended design. The design
section needs the amendment it was supposed to get, and the task item needs to reflect
reality (including the missing PDF tests from A2).

**Resolution (2026-12-11):** documentation only — no decision was made and no
approval status changed, since the Product Owner's 2026-08-28 adoption already
stands and `requirements.md` R1a already specifies the behavior.

- `07/design.md` §5's superseded sentence is replaced, and the implemented contract
  is recorded as a new **§5.1b**, written to the same shape as `08` §3.2
  (authorization, accepted formats, column identification, dates, the box/unit
  rule, item resolution, and the open items below).
- `07/tasks.md`'s implementation item now states the actual position and is
  **deliberately left unchecked** — A8, A9 and A10 are open and no browser/UAT
  verification has been run. Checking it off is the Product Owner's call.
- `specs/00-steering/revision-log.md` carries a dated entry, including the process
  note that the 2026-08-28 amendment asserted a design edit that was never made.
- `07/input-notes.md`'s matching open question is struck through and marked
  resolved rather than left to be re-litigated.

`gantt-mapping.md` needed no change; it has no CIPL-parsing row.

### A12. A two-row header defeated every exact-match synonym — HIGH ✅ FIXED 2026-12-11

**Found 2026-12-11 while fixing A6, not in the original audit.** The header scan
built one label per column as `` `${topVal} ${subVal}` `` and tested only that:

```ts
const val = combined.length > 0 ? combined : topVal;
```

`combined` is non-empty whenever the top cell is, so `val` was almost always the
joined string — and every exact-equality synonym (`val === "item"`, `=== "qty"`,
`=== "quantity"`, `=== "unit"`, `=== "pcs"`, `=== "material"`, `=== "status"`,
`=== "d/c"`, `=== "spec"`) could only fire when the row below happened to be blank
at that column. A single-row header followed straight by data joined "Qty" to the
first data value and left the column unmapped; combined with A5's fallback, the
import then read fixed positions instead.

**Resolution:** the column matcher is extracted into `columnFor(label)` and the
scan now tries the top cell on its own before the combined label —
`columnFor(topVal) ?? columnFor(combined)` — the same two-step
`dra-parser.ts:82` uses. A blank row is also no longer eligible as a header row; it
previously borrowed the labels of the row beneath it through `combined`, won the
scan on the earlier index, and left the real header row to be parsed as data.

Because this moved ~170 lines of matching conditions, a table-driven test now
asserts one representative label per field (16 cases) so the synonym set and its
precedence are locked against a silent narrowing.

---

## B. DRA → Pick Lists tab (`/inventory?tab=pick-lists`)

The surface in question is `MultiItemPickListDraft` → `DraImportReview` →
`parseDraDocumentAction` → `dra-parser.ts`. This path is sound; findings are smaller.

### B1. `DraImportModal.tsx` + `GeneratePickListForm.tsx` are unreferenced — MEDIUM ✅ FIXED 2026-12-11

`GeneratePickListForm` is imported nowhere outside its own file and a stale worktree
copy; `inventory/page.tsx` renders only `MultiItemPickListDraft`. `DraImportModal` is
reachable only from `GeneratePickListForm`. Both are dead code — and they carry the
weaker contract this audit would otherwise flag:

- `DraImportModal.tsx:73`, `:87`, `:220` use `requestedQty ?? packageCount ?? 0`,
  conflating **boxes** with **base units** — the exact ambiguity `dra-parser.ts`
  refuses to resolve on its own, applied straight into a "Quantity to pick" field
  that is in base units (`GeneratePickListForm.tsx:107`).
- It never sends `options`, so no column remapping is possible.
- Its catalog is a single synthetic row with the same code in all four code fields
  (`:46-54`), so `matchItemAgainstCatalog`'s field-level reporting is meaningless.

Recommendation: delete both rather than repair them. If the single-item import is
wanted again, it should route through `DraImportReview`'s contract.

**Resolution (2026-12-11):** both files deleted. A repository-wide search for
`GeneratePickListForm|DraImportModal` outside `.claude/` now returns only this
audit, `import-pipeline-remaining-work.md` and `revision-log.md` — no code, and no
tests referenced either file, so nothing else needed removing. Typecheck and the
suite are clean afterwards. The single-item import, if wanted again, routes through
`DraImportReview`.

### B2. `parseDraDocumentAction` does not revalidate the file on remap — LOW

`DraImportReview.readDocument` re-uploads the full file on every worksheet change or
"Re-read columns" click (`:94-101`). Each call re-runs the permission check and size
checks, which is correct, but a large workbook is re-sent and re-parsed per
interaction with no debounce. Acceptable today; worth noting if DRA files grow.

### B3. `header.customerOrganization` deprecated alias still assigned — LOW

`dra-parser.ts:109` sets the `@deprecated` field on every parse. No current consumer
reads it (`DraImportReview` uses `requestingOrganization` / `recipientOrganization`).
Safe to remove.

### B4. PDF fallback row extraction is loose — LOW

When no table header is found, `dra-parser.ts:237-241` falls back to a line regex that
accepts any `CODE QTY [UOM] [remarks]` shape. The parser does warn
(*"Review every PDF item and quantity…"*, `:243`) and the review surface requires
per-row item selection and quantity confirmation before anything is applied, so the
risk is contained by the review step rather than by the parser. Noted, not a defect.

---

## C. Shared: `lib/parsers/item-matcher.ts`

Used by both pipelines. No defects found in the scoring logic itself. Two notes:

- ~~`evaluateItem` returns `score: 100` on the **first** exact hit without checking
  whether a second catalog item also matches exactly (`:191-199`). `DraImportReview`
  compensates by requiring a unique top-scorer (`:46`); `CiPlImportModal` does not,
  so a duplicate code in the catalog silently resolves to whichever item the query
  returned first.~~ **Closed 2026-12-11 with A10**: the uniqueness condition moved
  into the shared `isAutomaticIdentity` predicate, so both surfaces refuse a tie
  rather than each having to detect it. `evaluateItem`'s short-circuit is unchanged
  and harmless — two items with the same code each score 100, and the tie is what
  the predicate tests.
- Matching runs client-side over the whole catalog for every parsed row
  (O(rows × catalog × fields), with Levenshtein inside). Fine at current catalog size;
  a 100-row CIPL against a few thousand items will block the main thread.

---

## Recommended order

1. ~~**A1** — add `receiving.confirm`, validate `wrrId`, `upsert: false`.~~ Done 2026-12-11.
2. ~~**A2** — port the v2 `PDFParse` call from `dra-parser.ts`, with a PDF test.~~ Done 2026-12-11.
3. ~~**A3**, **A4** — fix date reading; move the SPQ branch above package count.~~ Done 2026-12-11.
4. ~~**A5** — remove the fixed-column fallback.~~ Done 2026-12-11.
5. ~~**A6**, **A7** — box/unit + SPQ reconciliation; carry the package count
   through. Plus the line-number `itemCode` mis-mapping and **A12**.~~ Done 2026-12-11.
6. ~~**A11** — amend `07/design.md` §5 and reconcile `tasks.md:40`.~~ Done 2026-12-11.
7. ~~**B1** — delete the dead single-item DRA path.~~ Done 2026-12-11.
8. ~~**A8**–**A10** — link the stored object to the WRR, tighten validation messages,
   raise the auto-populate threshold.~~ Done 2026-12-11, with §C's duplicate-code
   note folded into A10.

Nothing on this list is open. What remains of the audit is **B3** (a one-line
deletion of the `header.customerOrganization` alias, tracked as W6 in
`import-pipeline-remaining-work.md`) and the watch items **B2** and **B4**, which
need no work now. The verification still owed on the 2026-12-11 CIPL work —
`design-system-auditor` on the rebuilt review modal, a browser/UAT pass over it, a
real CIPL PDF run end to end, and a sweep for unreferenced bucket objects — is
listed in `import-pipeline-remaining-work.md` and is the reason
`07/tasks.md`'s implementation item stays unchecked.
