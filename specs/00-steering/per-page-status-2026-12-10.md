# Per-Page Status — Audit Fixes and Lot-Group Changes (2026-12-10)

**Status:** Audit snapshot. **No fix in this table is implemented yet.** Every row reflects the code as of commit `bb0d799` (plus the `sin1` region pin).
**Source:** Automated scan of all 75 `app/**/page.tsx` folders, including each folder's colocated `.tsx` files. Counts are *match counts* (occurrences), not unique issues. Use them to prioritise, not as exact totals.
**Related:** `design-system-audit-remediation-plan.md`, `system-audit-and-implementation-plan-2026-12-10.md`, `receiving-lot-groups-and-location-customisation-amendment.md`.

## What each column means

| Column | Marker in code | Finding |
|---|---|---|
| Spinner | `animate-spin` or `LoadingSpinner` | Spinner used as loading state; must become a skeleton (D3, F8) |
| Blur | `backdrop-blur` | Translucent surface; not allowed on floor screens (F9) |
| Small text | `text-[11|12|14px]`, `text-xs`, `text-sm` | Below the 16px floor minimum on floor-visible text (F11). Office-only text may keep 14px |
| Lot field | `lotNumber` / `lot_number` references | Lot number is captured at WRR creation today; under the amendment it moves to receiving (R-LG-1, R-LG-2) |
| Modal | `<Modal` or `components/ui/Modal` | Uses the modal without focus management (F10, U1) |

## Per-route table

| # | Route | Source file | Spinner | Blur | Small text (<16px) | Lot field | Modal |
|--:|---|---|--:|--:|--:|--:|--:|
| 1 | `/approvals/[approvalId]` | `app/(authenticated)/approvals/[approvalId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 2 | `/approvals` | `app/(authenticated)/approvals/page.tsx` | 0 | 2 | 62 | 20 | 0 |
| 3 | `/billing-pricing/contracts/[id]` | `app/(authenticated)/billing-pricing/contracts/[id]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 4 | `/billing-pricing/contracts/[id]/rules/new` | `app/(authenticated)/billing-pricing/contracts/[id]/rules/new/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 5 | `/billing-pricing/contracts/new` | `app/(authenticated)/billing-pricing/contracts/new/page.tsx` | 1 | 0 | 1 | 0 | 0 |
| 6 | `/billing-pricing/contracts` | `app/(authenticated)/billing-pricing/contracts/page.tsx` | 1 | 0 | 1 | 0 | 0 |
| 7 | `/billing-pricing` | `app/(authenticated)/billing-pricing/page.tsx` | 2 | 5 | 91 | 0 | 0 |
| 8 | `/billing-pricing/soa/[id]` | `app/(authenticated)/billing-pricing/soa/[id]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 9 | `/billing-pricing/soa` | `app/(authenticated)/billing-pricing/soa/page.tsx` | 0 | 0 | 27 | 0 | 0 |
| 10 | `/billing-pricing/trading/policies` | `app/(authenticated)/billing-pricing/trading/policies/page.tsx` | 0 | 1 | 0 | 0 | 0 |
| 11 | `/billing-pricing/vmi/contracts` | `app/(authenticated)/billing-pricing/vmi/contracts/page.tsx` | 0 | 1 | 0 | 0 | 0 |
| 12 | `/billing-pricing/vmi` | `app/(authenticated)/billing-pricing/vmi/page.tsx` | 0 | 2 | 5 | 0 | 0 |
| 13 | `/billing-pricing/vmi/periods/[periodId]` | `app/(authenticated)/billing-pricing/vmi/periods/[periodId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 14 | `/billing-pricing/vmi/periods` | `app/(authenticated)/billing-pricing/vmi/periods/page.tsx` | 0 | 1 | 5 | 0 | 0 |
| 15 | `/billing-pricing/vmi/permits/[partyId]` | `app/(authenticated)/billing-pricing/vmi/permits/[partyId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 16 | `/billing` | `app/(authenticated)/billing/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 17 | `/dashboard` | `app/(authenticated)/dashboard/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 18 | `/design-system` | `app/(authenticated)/design-system/page.tsx` | 2 | 0 | 31 | 0 | 1 |
| 19 | `/documents` | `app/(authenticated)/documents/page.tsx` | 0 | 2 | 13 | 0 | 0 |
| 20 | `/enrollment` | `app/(authenticated)/enrollment/page.tsx` | 0 | 1 | 16 | 4 | 0 |
| 21 | `/inspection/[id]` | `app/(authenticated)/inspection/[id]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 22 | `/inspection` | `app/(authenticated)/inspection/page.tsx` | 1 | 2 | 26 | 1 | 0 |
| 23 | `/inventory` | `app/(authenticated)/inventory/page.tsx` | 3 | 4 | 219 | 74 | 0 |
| 24 | `/master-data/items/[itemId]/edit` | `app/(authenticated)/master-data/items/[itemId]/edit/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 25 | `/master-data/items/[itemId]` | `app/(authenticated)/master-data/items/[itemId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 26 | `/master-data/items/import` | `app/(authenticated)/master-data/items/import/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 27 | `/master-data/items/new` | `app/(authenticated)/master-data/items/new/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 28 | `/master-data/items` | `app/(authenticated)/master-data/items/page.tsx` | 1 | 1 | 23 | 0 | 0 |
| 29 | `/master-data/locations/[locationId]/edit` | `app/(authenticated)/master-data/locations/[locationId]/edit/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 30 | `/master-data/locations/[locationId]` | `app/(authenticated)/master-data/locations/[locationId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 31 | `/master-data/locations/bulk` | `app/(authenticated)/master-data/locations/bulk/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 32 | `/master-data/locations/new` | `app/(authenticated)/master-data/locations/new/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 33 | `/master-data/locations` | `app/(authenticated)/master-data/locations/page.tsx` | 0 | 0 | 0 | 2 | 0 |
| 34 | `/master-data/parties/[partyId]/edit` | `app/(authenticated)/master-data/parties/[partyId]/edit/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 35 | `/master-data/parties/[partyId]` | `app/(authenticated)/master-data/parties/[partyId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 36 | `/master-data/parties/new` | `app/(authenticated)/master-data/parties/new/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 37 | `/master-data/parties` | `app/(authenticated)/master-data/parties/page.tsx` | 0 | 1 | 29 | 0 | 0 |
| 38 | `/migration` | `app/(authenticated)/migration/page.tsx` | 3 | 0 | 0 | 0 | 0 |
| 39 | `/migration/success` | `app/(authenticated)/migration/success/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 40 | `/outgoing` | `app/(authenticated)/outgoing/page.tsx` | 1 | 0 | 61 | 1 | 0 |
| 41 | `/` | `app/(authenticated)/page.tsx` | 15 | 25 | 769 | 190 | 1 |
| 42 | `/pick-lists/[pickListId]/dispatch` | `app/(authenticated)/pick-lists/[pickListId]/dispatch/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 43 | `/pick-lists/[pickListId]/edit` | `app/(authenticated)/pick-lists/[pickListId]/edit/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 44 | `/pick-lists/[pickListId]/pick` | `app/(authenticated)/pick-lists/[pickListId]/pick/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 45 | `/pick-lists/[pickListId]/print` | `app/(authenticated)/pick-lists/[pickListId]/print/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 46 | `/pick-lists/[pickListId]/receipt` | `app/(authenticated)/pick-lists/[pickListId]/receipt/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 47 | `/pick-lists` | `app/(authenticated)/pick-lists/page.tsx` | 0 | 0 | 7 | 18 | 0 |
| 48 | `/portal/documents` | `app/(authenticated)/portal/documents/page.tsx` | 0 | 0 | 2 | 0 | 0 |
| 49 | `/portal/inventory` | `app/(authenticated)/portal/inventory/page.tsx` | 0 | 0 | 1 | 4 | 0 |
| 50 | `/portal/labels` | `app/(authenticated)/portal/labels/page.tsx` | 0 | 0 | 0 | 1 | 0 |
| 51 | `/portal/notifications` | `app/(authenticated)/portal/notifications/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 52 | `/portal/orders` | `app/(authenticated)/portal/orders/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 53 | `/portal` | `app/(authenticated)/portal/page.tsx` | 0 | 0 | 3 | 5 | 0 |
| 54 | `/profile` | `app/(authenticated)/profile/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 55 | `/receiving/[wrrId]/edit` | `app/(authenticated)/receiving/[wrrId]/edit/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 56 | `/receiving/[wrrId]` | `app/(authenticated)/receiving/[wrrId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 57 | `/receiving/[wrrId]/pre-alert` | `app/(authenticated)/receiving/[wrrId]/pre-alert/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 58 | `/receiving/[wrrId]/print` | `app/(authenticated)/receiving/[wrrId]/print/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 59 | `/receiving/[wrrId]/receipt` | `app/(authenticated)/receiving/[wrrId]/receipt/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 60 | `/receiving/[wrrId]/receive` | `app/(authenticated)/receiving/[wrrId]/receive/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 61 | `/receiving/new` | `app/(authenticated)/receiving/new/page.tsx` | 0 | 0 | 16 | 16 | 0 |
| 62 | `/receiving` | `app/(authenticated)/receiving/page.tsx` | 0 | 5 | 83 | 58 | 0 |
| 63 | `/reports` | `app/(authenticated)/reports/page.tsx` | 0 | 0 | 71 | 0 | 0 |
| 64 | `/settings/general` | `app/(authenticated)/settings/general/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 65 | `/settings` | `app/(authenticated)/settings/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 66 | `/settings/security` | `app/(authenticated)/settings/security/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 67 | `/settings/team` | `app/(authenticated)/settings/team/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 68 | `/sync` | `app/(authenticated)/sync/page.tsx` | 1 | 0 | 0 | 0 | 0 |
| 69 | `/transfers/[transferId]/execute` | `app/(authenticated)/transfers/[transferId]/execute/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 70 | `/transfers/[transferId]/inspect` | `app/(authenticated)/transfers/[transferId]/inspect/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 71 | `/transfers/[transferId]` | `app/(authenticated)/transfers/[transferId]/page.tsx` | 0 | 0 | 0 | 0 | 0 |
| 72 | `/transfers/new` | `app/(authenticated)/transfers/new/page.tsx` | 0 | 0 | 0 | 1 | 0 |
| 73 | `/transfers` | `app/(authenticated)/transfers/page.tsx` | 0 | 2 | 1 | 1 | 0 |
| 74 | `/accept-invite` | `app/accept-invite/page.tsx` | 0 | 0 | 18 | 0 | 0 |
| 75 | `/login` | `app/login/page.tsx` | 0 | 0 | 8 | 0 | 0 |

## Reading the table

- **Pages with 0 in every column** (for example `/approvals/[approvalId]`) may still have problems the scan cannot see: missing skeletons for data loading, focus order, or layout at 375px. They need the browser review in P6.
- **Lot field counts** include database and API references. They show where the amendment reaches, not what needs editing.
- **Floor vs office tier** is not recorded in this table. Assign it per route during P6.

## Not checked by this scan

- Runtime loading states (only the code path is visible).
- Role-gated content.
- Viewport behaviour at 375, 430, 768, and 1280px.
- Contrast of computed colours.

These are covered by authenticated browser review (P6), which needs seeded accounts.
