# Import Pipeline — Remaining Work

Status: Open work items. Not an approval document — no decision is recorded here.
Date: 2026-12-11
Parent: `specs/00-steering/import-pipeline-audit-2026-12-11.md`
Owning specs: `07-incoming-receiving` (CIPL), `08-outgoing-withdrawal-and-two-stage-commitment` (DRA)
Landed so far: commit `5edb8e31` — A1–A7, A11, A12 closed. Then, 2026-12-11,
**W1, W2, W3, W4 and W5 closed** (audit A8, A10, §C, A9 and B1): see the dated
resolution notes in the parent audit. **W6 and the watch items W7–W9 remain**,
along with the verification listed at the end of this file.

This is the backlog left after the 2026-12-11 CIPL correction. Each item states
what is wrong, where it lives, what "done" means, and what has to be true before
it can be ticked. Items are independent of each other unless noted.

---

## Priority 1 — correctness and data integrity

### W1 (was A8) — The uploaded CIPL object is orphaned ✅ CLOSED 2026-12-11

Closed by linking the returned path through to `wrr_documents.cipl_file_url` and
writing a `wrr_imported_from_cipl` audit row. On the "not written until submit, or
reclaimable" choice: **reclaimable**, recorded in `07` §5.1b — objects live under
`cipl/{wrr_id}/`, so one whose id matches no row is sweepable; no sweep job is
scheduled yet. The client-supplied path is confined to the WRR's own prefix in
`validateCreateWrr`. Original text below.

**Severity:** Medium · **Spec:** `07` §5.1b · **Touches:** `wrr_documents`, `audit_log`

`uploadAndParseCiplDocument` returns `path`, and
`CiPlImportModal.handleFileSelect` ignores it. Nothing ever writes
`wrr_documents.ciplFileUrl`. Two consequences:

- The private `cipl-documents` bucket accumulates files belonging to no row. The
  object is written under a browser-generated WRR id that, at upload time, matches
  no record and may never be submitted — the operator can abandon the form.
- A receiving document can be populated from a CIPL with no link back to the file
  it came from, and with no `audit_log` entry for the import.

**Done when:**

- The returned `path` is carried through the modal to the WRR form and persisted to
  `wrr_documents.ciplFileUrl` in the same transaction that creates the WRR.
- An `audit_log` row is written for the import, naming the actor, the WRR, the
  object path, and the row count applied.
- Objects for WRRs that were never submitted are either not written until submit,
  or are reclaimable — decide which and record it in `07` §5.1b. The simpler option
  is to hold the parsed result in memory and upload on submit; that also removes the
  need for the client-generated id to be trusted at all.

**Tests:** extend `lib/actions/__tests__/cipl-import-action.test.ts` for the path
round-trip; add a receiving-action test asserting the `ciplFileUrl` write and the
`audit_log` entry.

**Note:** the orphan question interacts with the A1 fix. `wrrId` is now
UUID-validated, but it is still client-generated and unverified against any row.
Uploading on submit closes both at once — prefer that unless there is a reason not
to.

---

### W2 (was A10) — Auto-populating the catalog item on a medium-confidence match ✅ CLOSED 2026-12-11

Closed with one shared predicate, `isAutomaticIdentity` in
`lib/parsers/item-matcher.ts`, applied by both review surfaces. Original text
below.

**Severity:** Medium · **Spec:** `07` §5.1b · **Touches:** `CiPlImportModal.tsx:109`,
`lib/parsers/item-matcher.ts`

The modal auto-selects the catalog item at confidence `high` **or `medium`** — any
score ≥ 65. That band includes Levenshtein fuzzy hits (81–85) and pure
description-overlap hits (up to 75, `item-matcher.ts:283`). The row is labelled
"Suggested", but `itemId` is already committed and Apply is enabled, so an operator
who trusts the screen can receive stock against the wrong item.

The DRA side already settled this, with the rule written down at
`DraImportReview.tsx:44-46`: *"A fuzzy or description match is a suggestion, never
an automatic identity."* It requires score ≥ 95, a matched field other than `name`,
**and** a unique top-scorer.

**Done when:** `CiPlImportModal` applies the same three conditions; anything weaker
renders as an unselected suggestion the operator must confirm. Do not duplicate the
predicate — extract it so both review surfaces share one implementation.

**Tests:** a fuzzy-hit row leaves `itemId` empty and blocks Apply; an exact unique
hit still auto-populates; two catalog items with the same code auto-populate
neither.

---

### W3 (was C note) — Duplicate catalog codes resolve silently ✅ CLOSED 2026-12-11

Folded into W2 as that entry anticipated: the uniqueness condition lives in the
shared predicate, so a tie is refused at both surfaces rather than each having to
detect it. `evaluateItem`'s short-circuit is unchanged — two items with the same
code each score 100, and the tie is what the predicate tests. Original text below.

**Severity:** Medium · **Touches:** `lib/parsers/item-matcher.ts:191-199`

`evaluateItem` returns `score: 100` on the **first** exact hit without checking
whether a second catalog item matches exactly too. `DraImportReview` compensates by
requiring a unique top-scorer; `CiPlImportModal` does not. A duplicate code in the
catalog therefore resolves to whichever item the query happened to return first.

Folded into W2 if the shared predicate requires uniqueness. Listed separately
because the matcher itself should report the ambiguity rather than leave every
caller to detect it.

**Done when:** the matcher reports that a tie exists, and both review surfaces
surface it as a choice rather than a silent pick.

---

## Priority 2 — validation and operator messaging

### W4 (was A9) — Validation gaps on the CIPL upload ✅ CLOSED 2026-12-11

All four closed: extension-based validation with separate parse/attach format
sets, the DRA action's wording for the rejection, thousands separators stripped
plus a per-row warning for an unreadable quantity, and the summary-row test
anchored to the first populated cell. Original text below.

**Severity:** Medium / Low · **Spec:** `07` §5.1b,
`specs/00-steering/error-message-writing-guide.md` · **Touches:**
`lib/receiving/cipl-upload.ts`, `lib/parsers/cipl-parser.ts`

Four distinct defects, all small:

1. **Validation and dispatch disagree.** `validateCiplFile` checks only the
   client-declared MIME type, while `parseCiplDocument` dispatches on the file
   **extension**. A `.pdf` declared `text/csv` passes validation and is routed to
   the PDF parser. The DRA action validates the extension
   (`inventory/_actions.ts:92`) — mirror it.
2. **The rejection message is wrong.** `cipl-upload.ts:45` says *"Only PDF, PNG, or
   JPEG files are accepted"* when xlsx/xls/csv are also accepted. That is the exact
   message shown to a user whose `.csv` the browser types as `""` — it names
   formats that would not work and omits the one that would. Contrary to the error
   message guide.
3. **Non-numeric quantities fail silently.** `"1,200"` becomes `NaN` →
   `expectedQty: undefined` with no warning (`cipl-parser.ts:395`).
   `dra-parser.ts:111-117` emits a per-row warning naming the source row. Decide
   whether to also strip thousands separators, or only to warn — warn at minimum.
4. **The summary-row filter is too greedy.** It drops any row where *any* cell
   contains `"total"`, `"page "`, etc., so a legitimate description such as
   "TOTAL MIX CAP" is silently discarded. `dra-parser.ts:124-126` anchors the same
   test to the first populated cell.

**Done when:** extension-based validation, corrected message wording reviewed
against the error-message guide, a per-row warning for unparseable quantities, and
the anchored summary-row test.

**Tests:** one per numbered defect in `cipl-parser.test.ts` /
`cipl-import-action.test.ts`. Item 4 needs a fixture row whose description contains
"total".

---

## Priority 3 — dead code and cleanup

### W5 (was B1) — Delete the unreferenced single-item DRA path ✅ CLOSED 2026-12-11

Both files deleted; no code reference and no test referenced either. Original text
below.

**Severity:** Medium · **Spec:** `08` §3.2 · **Touches:**
`app/(authenticated)/inventory/_components/DraImportModal.tsx`,
`GeneratePickListForm.tsx`

`GeneratePickListForm` is imported nowhere outside its own file and a stale
worktree copy; `inventory/page.tsx` renders only `MultiItemPickListDraft`.
`DraImportModal` is reachable only from `GeneratePickListForm`. Both are dead — and
both carry the weaker contract this audit would otherwise have to flag:

- `requestedQty ?? packageCount ?? 0` (`DraImportModal.tsx:73`, `:87`, `:220`)
  conflates **boxes** with **base units**, feeding a "Quantity to pick" field that is
  in base units. This is the exact ambiguity `dra-parser.ts` refuses to resolve on
  its own.
- It never sends `options`, so no column remapping is possible.
- Its catalog is a single synthetic row with the same code in all four code fields,
  making `matchItemAgainstCatalog`'s field-level reporting meaningless.

**Done when:** both files are deleted, not repaired. If the single-item import is
wanted again later, it routes through `DraImportReview`'s contract. Confirm no
import remains (`rg "GeneratePickListForm|DraImportModal"`) and that the build is
clean afterwards.

---

### W6 (was B3) — Remove the deprecated `header.customerOrganization` alias

**Severity:** Low · **Touches:** `dra-parser.ts:109`

The `@deprecated` field is assigned on every parse and read by no current consumer
(`DraImportReview` uses `requestingOrganization` / `recipientOrganization`). Safe to
remove once a grep confirms no reader.

---

## Priority 4 — watch items, no action yet

### W7 (was B2) — `parseDraDocumentAction` re-uploads on every remap

`DraImportReview.readDocument` re-sends the whole file on each worksheet change or
"Re-read columns" click. The permission and size checks re-run correctly; the cost
is bandwidth and re-parse time with no debounce. Acceptable at current DRA file
sizes. Revisit if DRA workbooks grow or operators report lag.

### W8 (was C note) — Client-side matching is O(rows × catalog × fields)

Matching runs in the browser over the whole catalog for every parsed row, with
Levenshtein inside. Fine at today's catalog size; a 100-row CIPL against a few
thousand items will block the main thread. Revisit when either number grows —
move to the server or index by code first.

### W9 (was B4) — DRA PDF fallback row extraction is loose

With no table header found, `dra-parser.ts:237-241` accepts any
`CODE QTY [UOM] [remarks]` line shape. The parser warns, and the review surface
requires per-row item selection and quantity confirmation before anything applies,
so the risk is contained by the review step. Noted, not a defect. No action.

---

## Verification still owed on the work already landed

These are not defects — they are gaps in what has been *proven* about the
2026-12-11 CIPL fixes.

- **No browser or UAT verification has been run.** All 52 tests pass and the build
  is clean, but the rebuilt CIPL review modal (quantity, Counted In, SPQ, Resolves
  To, the conflict messages, the Apply block) has not been exercised by a person on
  a real screen. Floor-priority rules in
  `specs/00-steering/ui-ux-design-plan.md` §3 have not been checked against the new
  columns — the modal gained three inputs per row and nobody has looked at it on a
  handheld width.
- **`design-system-auditor` has not reviewed the modal changes.** Per CLAUDE.md,
  `frontend-builder` work hands off to it before a component is considered done.
- **`07/tasks.md`'s implementation item is deliberately unchecked.** It stays
  unchecked until W1, W2 and W4 are closed and the verification above is done.
  Checking it off is the Product Owner's call, not an implementer's.
- **`0094_cipl_documents_bucket_spreadsheet_types.sql` is verified as SQL, not
  end to end.** `db-migration-verifier` ran the full 0001–0094 chain on real
  PostgreSQL 16.14 in the project's hosted-shape harness
  (`supabase/tests/0087-0093-hosted-shape-apply.sh`, migrations applied as the
  non-superuser `postgres`): 0094 applies cleanly after 0093, is idempotent
  across three runs, leaves exactly the six MIME types with `public = false` and
  `file_size_limit = 10485760`, alters no other bucket row (full before/after
  snapshot), and leaves `0030`'s two `storage.objects` policies byte-identical.
  Three things that run **did not** prove, because vanilla Postgres has no
  `storage` schema and the repo's `supabase/tests/local-stub.sql` stands in for
  it: that the hosted `postgres` role holds `UPDATE` on `storage.buckets` (in
  the harness it is a member of the owner role, so the grant question cannot be
  discriminated — `0030` already `INSERT`s into the same table, which is
  precedent but not proof); that hosted's extra columns, `updated_at` among
  them, need anything this `UPDATE` does not set; and, most importantly, **that
  a spreadsheet CIPL upload now actually stores**. Storage enforces
  `allowed_mime_types` in the Storage API, not in a database constraint, so 0094
  changes a row and the end-to-end claim behind A8a still needs one real `.xls`
  upload against a Supabase project. Do that before relying on the document link
  or the import audit row for spreadsheet CIPLs.
- **No sweep job exists for unreferenced bucket objects.** W1 decided they are
  reclaimable (objects live under `cipl/{wrr_id}/`), but nothing sweeps them yet.
  Note the caveat the RBAC review raised: because `0030`'s INSERT policy is
  capability-level, an object planted under a *real* WRR id would not look
  unreferenced to such a sweep.
- **The storage policies are capability-level, not per-WRR.** See the A8a/A8b
  block in the parent audit for the four items raised by `rbac-rls-reviewer` and
  deliberately left for their own work.
- **Only the CIPL PDF path is mock-tested.** The three new PDF tests mock the
  `PDFParse` class, which locks the call shape against the v1 regression but proves
  nothing about a real PDF. A genuine sample CIPL PDF has never been run through
  the pipeline — there is no such file in `test-samples/`. Worth obtaining one.

---

## Unrelated repo issue found during this work

Bare `npm test` picks up `.claude/worktrees/boardui-tailwind-v4-afc4c9/`, which has
its own `node_modules` with a different React, and 9 React Testing Library tests
fail there. `.claude` is not in vitest's `exclude` list (`vitest.config.mts`).

Workaround in use:

```
npx vitest run --exclude '**/node_modules/**' --exclude '**/.claude/**'
```

Fix is a one-line addition to the `exclude` array. Not done here because
`vitest.config.mts` is outside this change's scope and another session has been
editing shared config this week.

---

## Suggested order

1. ~~**W5**, **W6** — deletions, no behavior change, clears the field.~~ W5 done
   2026-12-11; **W6 still open**.
2. ~~**W1** — decide upload-on-submit vs. reclaim first.~~ Done 2026-12-11:
   reclaim, recorded in `07` §5.1b.
3. ~~**W2** + **W3** — one shared match-confidence predicate, both surfaces.~~
   Done 2026-12-11.
4. ~~**W4** — four small validation fixes in one pass.~~ Done 2026-12-11.
5. **W6**, then verification: `design-system-auditor` on the modal, then UAT, then
   the `07/tasks.md` checkbox.

W7, W8, W9 need no work now. One item was added to the verification list by this
round: no sweep job exists yet for bucket objects belonging to abandoned staging
forms (W1's decided-but-unscheduled housekeeping).
