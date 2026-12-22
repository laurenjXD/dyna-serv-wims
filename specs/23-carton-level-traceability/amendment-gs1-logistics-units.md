# Amendment — GS1 Logistics-Unit Identity and Aggregation Events

Status: **Withdrawn (2026-12-10). Not adopted.** The Product Owner decided DSGC will not use GS1. Pallet IDs are internal serialized IDs (see `amendment-pallet-label-format.md`). This file is kept for the record only. No implementation code may be written against it.
Owner: Product Owner (decisions), implementation lead (plan)
Affects: `23-carton-level-traceability`, `07-incoming-receiving`, `08-outgoing-withdrawal-and-two-stage-commitment`, `11-transfer-and-inspection`, `18-barcode-integration`, `01-core-data-model` (new event table and columns only), `24-data-migration-and-seeding` (migration-origin identities)

## 1. Why this amendment

The current `23` design gives every box a physical QR at receiving. Vendor pallets arrive shrink-wrapped, so that label can't be applied without unwrapping. Cases also need identities after a pallet is split, opened, inspected, or partly withdrawn.

Industry practice (GS1 General Specifications and EPCIS event model, used in retail, pharma, and third-party logistics) resolves this by:

1. Identifying each **logistics unit** (pallet or case that is handled, moved, or shipped as a unit) with a **GS1 SSCC**.
2. Identifying lot and expiry with GS1 **Application Identifiers** (AI 10 lot, AI 17 expiry), printed on the label beside the SSCC.
3. Recording changes in grouping (pack, unpack, split, breakout) as **aggregation / disaggregation events** with a parent-child link, instead of relabelling or overwriting identities.
4. Keeping the physical label at the level the warehouse actually handles: the pallet at receiving, and each case when it is first removed from a sealed unit.

This matches the decisions already in review: the pallet is the default identity, child pallets are created by splits, and boxes are labelled when they are opened.

## 2. Decisions proposed for Product Owner sign-off

| # | Topic | Proposed decision |
|---|---|---|
| G1 | Identity standard | Every logistics unit (pallet, split child pallet, opened case) has a **GS1 SSCC** (AI 00, 18 digits, mod-10 check digit). The `carton_id` column keeps its text type and stores the SSCC. The `DSGC-CTN-YYYYMMDD-NNNNNN` format is retired for new units. Existing units keep their current IDs (see G6). |
| G2 | Vendor SSCC reuse | If a vendor pallet label carries a valid SSCC that is not already in the system, reuse it. Otherwise DSGC issues one. |
| G3 | Company prefix | DSGC issues SSCCs from its own GS1 company prefix. **Prerequisite:** DSGC must hold a GS1 company prefix. Until it does, this amendment cannot be implemented. |
| G4 | Lot and expiry | The label encodes AI 10 (lot) and, where captured, AI 17 (expiry). The lot number is the lot group number from `receiving-lot-groups-and-location-customisation-amendment.md`. |
| G5 | Item identity | Where the enrolled `items.barcode` is a valid GTIN, the label encodes AI 01 (GTIN). Otherwise the internal item barcode stays as it is. |
| G6 | Existing units | Units already created keep their current IDs. Only new units use SSCC. Migration-origin units (`24` amendment) use a DSGC-issued SSCC when confirmed. |
| G7 | Sealed-unit custody | A sealed pallet is tracked by pallet SSCC and carton count. Individual cases inside it have derived identities (pallet SSCC + position) without a physical label until breakout. This is accepted as standard pallet-level custody. |
| G8 | Breakout labelling | A case receives a physical SSCC label at the moment it is removed from a sealed pallet, for a pick, withdrawal, inspection sample, or split. Breakout is recorded as an event. |
| G9 | Dispatch scan | Unchanged from `08` R12: one scan per committed line. The scan may be a pallet SSCC (whole-pallet line) or a labelled case SSCC (partial line). |

## 3. Requirements (draft, R-SS-n)

- **R-SS-1** WHEN a new logistics unit is created, THE SYSTEM SHALL assign a unique GS1 SSCC (G1–G3) and SHALL never reuse an issued SSCC.
- **R-SS-2** THE SYSTEM SHALL validate the check digit of any SSCC it reads or stores and SHALL reject an invalid one with a recoverable reason.
- **R-SS-3** THE SYSTEM SHALL record every change in unit grouping as an append-only aggregation event with: event type (`aggregate`, `disaggregate`, `split`, `breakout`, `combine`), parent unit, child units, quantity, lot, location, actor, and timestamp.
- **R-SS-4** A sealed pallet with no breakout SHALL be identified by its SSCC and carton count, and SHALL NOT require a physical label on each case (G7).
- **R-SS-5** WHEN a case is removed from a sealed unit, THE SYSTEM SHALL require a breakout event before the case can be picked, inspected, withdrawn, or split (G8).
- **R-SS-6** Dispatch SHALL accept one SSCC for each committed line, whether that SSCC identifies a whole pallet or a labelled case in the line's assigned set (G9).
- **R-SS-7** Label payloads SHALL follow the GS1 application-identifier syntax (AI 00, 01, 10, 17 as applicable). The human-readable text SHALL show the same values.
- **R-SS-8** Every SSCC, lot, and GTIN printed on a label SHALL be read back from the database at print time, not typed by the user.

## 4. Impacts on approved specs (to be reconciled only after sign-off)

| Spec | Change |
|---|---|
| `23` requirements R1, R9 | Carton identity is the SSCC of the logistics unit, not every physical box. Physical labels apply at breakout (G8). |
| `23` requirements R11 | Stage 1 reservation names exact `inventory_units` rows. These rows exist from receiving with derived identities, so reservation stays exact (see §5). |
| `23` requirements R12 | Dispatch accepts a pallet SSCC or a labelled case SSCC (R-SS-6). |
| `18` barcode | Add GS1-128 (Code 128) and GS1 DataMatrix / QR payloads that use the application identifiers in R-SS-7. |
| `07` receiving | Pallet SSCC label applied at receiving (or reused vendor SSCC). Lot group maps to one pallet, or several pallets with the same lot. |
| `08` dispatch | Accepts pallet or case SSCC scans per line (R-SS-6). |
| `11` inspection | Inspection sample is a breakout event (R-SS-5). Inspection outcome is recorded against the case and the parent pallet status. |
| `01` data model | Add an append-only `logistics_unit_events` table (R-SS-3), a `parent_unit_id` column on `inventory_units`, and an `identity_scheme` column (`sscc`, `legacy`, `migration`). No change to `lot_location_balances` (remains the quantity authority). |
| `24` migration | Migration-origin units use DSGC-issued SSCCs when confirmed. |

## 5. Why reservations still work

Sealed cases already exist as `inventory_units` rows with derived identities from the moment the pallet is received. Stage 1 can therefore reserve exact cases without a physical label. The physical label is applied at breakout (G8). This keeps `08` R3 and `23` R11 unchanged in effect.

## 6. Open decisions for Product Owner

1. **GS1 company prefix:** does DSGC hold one, or should it be obtained before build?
2. **Vendor SSCC reuse (G2):** accept vendor SSCCs when they are valid and unique?
3. **Sealed-unit custody (G7):** accept pallet-level custody for sealed stock, as is standard practice?
4. **Expiry (G4):** is expiry captured per lot group, so AI 17 can be printed?
5. **Label stock:** GS1-128 labels or GS1 DataMatrix labels for the handheld printers?

## 7. Implementation sequence (after sign-off only)

1. GS1 company prefix in place (G3). Blocks everything else.
2. Schema: `logistics_unit_events`, `parent_unit_id`, `identity_scheme`.
3. SSCC generation and check-digit validation (R-SS-1, R-SS-2). RED tests first.
4. Receiving pallet label and lot group mapping (`07`).
5. Breakout event and case label (R-SS-5, G8). Playwright scanner simulation.
6. Dispatch SSCC scan per line (R-SS-6).
7. Inspection breakout (`11`).
8. Migration units (`24`).

Testing follows `testing.md`: Vitest for check digits and payloads, real-Postgres for events and RLS, Playwright for scanner flows.

## 8. Sign-off

- [ ] Product Owner approval — pending
- [ ] Second sign-off — pending
