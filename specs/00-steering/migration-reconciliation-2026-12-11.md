# Migration reconciliation: proposal for one migration chain (2026-12-11)

Status: **Proposal — awaiting Product Owner decisions (§6).** No migration file has been renamed and nothing has been applied to hosted. This is phase P3 of `system-audit-and-implementation-plan-2026-12-10.md`.

## 1. Method

- Every remote branch's `supabase/migrations/*.sql` was listed by filename and git blob hash. 33 branches carry migrations.
- The four active lines are `bam`, `custom`, `v1` and `boardui-docs`. For every file version on those lines, the objects it creates were extracted: tables, views, columns, functions, types, roles, schemas, constraints, indexes, policies, storage buckets, permission seeds and cron jobs.
- Up to four of those objects per file were checked for existence on the hosted project `dyna-serv-wims` (`umyvanbqxwoebvgcxjep`), using read-only catalog queries.
- Every "missing" result was then rechecked by hand. Four turned out to be false alarms: Postgres truncates names longer than 63 characters, `0049` renames its own type, and `0067` drops the column `0066` adds.
- 14 files only change data or grants, so they could not be checked this way (§3.3).
- Hosted's migration-history tables cannot be used as evidence. Each holds one non-numeric row (see the 2026-12-10 revision-log entry).

## 2. The lines and where they diverge

| Line | Last migration | Common ancestor with `bam` | Commits not on `bam` |
|---|---|---|---|
| `bam` (hosted follows this) | `0078_pick_list_supplier_item_code_snapshot` | — | — |
| `custom` | `0084_dashboard_configurations` | `c66ed3ea` (2026-11-04) | 53 |
| `v1` | `0080_one_pallet_per_position` | `c66ed3ea` (2026-11-04) | 73 |
| `boardui-docs` / `phase-1-carton-identity-inspection-cases` | `0083_user_profiles_password_changed_at` | `c66ed3ea` (2026-11-04) | `v1` + 5 |

Relationships between the lines:

- `custom` and `v1` share a base from 2026-12-10. Since then `custom` has 7 commits of its own and `v1` has 27.
- `bam` has 14 commits that no other line has: the CIPL parser and mapping work, and its `0077`/`0078`.

Every file below `0070` is byte-identical across the four active lines. From `0070` up, the lines disagree:

| Number | `bam` | `custom` | `v1` | `boardui-docs` | On hosted |
|---|---|---|---|---|---|
| `0072` | `offline_scan_replay_receipts` (`custom` and `bam` fixes in PRs #7/#8) | same | same | same | **No** |
| `0076` | `material_expiry_policy`, with the `CREATE` grant | without the grant (PR #7 syncs it) | without the grant | without the grant | Yes, `bam`'s copy |
| `0077` | `cipl_mapping_and_packaging_snapshots` | `receiving_lot_groups` | `receiving_lot_groups` | `receiving_lot_groups` | `bam`'s only |
| `0078` | `pick_list_supplier_item_code_snapshot` | — | `location_free_label_and_pick_sequence` | same as `v1` | `bam`'s only (a data update, so not checkable in the catalog; see §3.3) |
| `0079` | — | — | `pallets` | `pallets` | No |
| `0080` | — | — | `one_pallet_per_position` | same | No |
| `0081` | — | — | — | `carton_identity_pallet_link_and_breakout` | No |
| `0082` | — | — | — | `inspection_cases_per_lot_group` | No |
| `0083` | — | — | — | `user_profiles_password_changed_at` | No |
| `0084` | — | `dashboard_configurations` | — | — | **Partial — see §4** |
| `0085` | — | `expiry_policy_writer_schema_create` (PR #7) | — | — | No |

Older divergences live only on stale branches. `main`, `track-*`, `signup`, `sync-stitch-design` and others carry different copies of `0008`, `0009`, `0019`, `0025` and `0051`. No active line uses those copies, and none should ever be applied from those branches.

## 3. What hosted has actually applied

### 3.1 Applied

58 of the 97 file versions on the active lines are confirmed applied:
- `0001`–`0071`, except the gaps in §3.2;
- `0073`–`0076` (`bam` copy of `0076`);
- `bam`'s `0077`.

### 3.2 Gaps: in the shared chain but not on hosted

| File | Evidence on hosted |
|---|---|
| `002701_user_profiles_self_update` | no `user_profiles_update_self` policy |
| `0029_outgoing_commitment_update_policies` | no `inventory_commitments_update`, `inventory_commitment_lines_update` or `lot_location_balances_update` policies |
| `0032_commitment_expiry_cron_sweep` | no `expire_stale_commitments()`, no cron job |
| `0033_fifo_override_consumption` | no `consume_fifo_override_approval()` |
| `0036_vmi_daily_balance_cron_schedule` | no `pg_cron` or job (already decision D7) |
| `0037_dispatch_execute_update_policies` | no `*_dispatch_update` or `pick_lists_pick_execute_update` policies |
| `004101_vmi_billing_dynamic_rls` | no `vmi_billing_periods` or `vmi_charge_lines` policies |
| `0041_vmi_billing_contract_terms_and_permits_rls` | no `vmi_contract_terms.read`/`.manage` permissions |
| `0045_delivery_receipts_delete_policy` | no `delivery_receipts_delete` storage policy |
| `0047_vmi_billing_remaining_rls` | no VMI billing policies |
| `0051_contract_billing_frequency` | no `billing_frequency` column (the type exists) |
| `0065_location_zone_tracking_fields` | no `locations_zone_allowed`/`_fields_valid` constraints or zone guard |
| `0072_offline_scan_replay_receipts` | no `offline_internal` schema |

Four of these gaps sit next to a migration that shares its number: `002701` beside `0027`, `0032` beside `003201`, `0033` beside `003301`, and `004101` beside `0041`. That points to a tool that tracks migrations by number and skipped one file of each same-numbered pair. That doesn't explain all the gaps: `0029`, `0037`, `0045`, `0047`, `0051` and `0065` have no same-numbered partner.

The likely consequence is that several office/floor write paths that depend on these RLS policies fail on hosted today, including dispatch, commitment updates, VMI billing and delivery-receipt delete. This needs a functional check before the catch-up.

### 3.3 Could not be checked structurally

These files only change data or grants, so the catalog can't confirm them:
- `0015`, `0027`, `0028`, `0031`;
- `0057`, `0058`, `005901`, `0062_align_pdf_rack_locations_a_i`, `0063`, `0064`;
- `0067`, `0071_remove_approval_reason_min_length`, `0073`;
- `bam`'s `0078`.

Their effects can be checked against the data if needed: rack locations, seed categories and the item-code snapshots.

## 4. Hand-applied change to hosted (2026-12-11)

`public.permissions` on hosted has the `dashboard.customize` row, granted to Supervisor and Administrator. It was created **2026-12-11 05:41:26 UTC**, minutes after the dashboard-customization commits on `custom`.

The row comes from `custom`'s `0084`, but `0084`'s table (`dashboard_configurations`), index and policies are **not** on hosted. Part of an unmerged migration was therefore applied to production by hand.

**Recommendation:** freeze hand edits to hosted until this reconciliation lands.

## 5. Proposed canonical chain

The principle, following D5: migrations hosted has applied keep their number and text. Unapplied files may be renumbered, keeping their dependency order.

1. **`0001`–`0078`: `bam`'s files**, with the PR #7/#8 fixes to `0072` and `0076`. On `bam`, `0077` is `cipl_mapping_and_packaging_snapshots` and `0078` is `pick_list_supplier_item_code_snapshot`. Both are applied on hosted, so they keep their numbers.
2. **The unapplied tail is renumbered as a block after `0078`**, keeping its current relative order. Dependencies found: `inspection_cases_per_lot_group` needs `receiving_lot_groups`, and `one_pallet_per_position` and `carton_identity_pallet_link_and_breakout` need `pallets`.

   | New | Old | From |
   |---|---|---|
   | `0079_receiving_lot_groups` | `0077` | `custom`/`v1`/`boardui-docs` |
   | `0080_location_free_label_and_pick_sequence` | `0078` | `v1`/`boardui-docs` |
   | `0081_pallets` | `0079` | `v1`/`boardui-docs` |
   | `0082_one_pallet_per_position` | `0080` | `v1`/`boardui-docs` |
   | `0083_carton_identity_pallet_link_and_breakout` | `0081` | `boardui-docs` |
   | `0084_inspection_cases_per_lot_group` | `0082` | `boardui-docs` |
   | `0085_user_profiles_password_changed_at` | `0083` | `boardui-docs` |
   | `0086_dashboard_configurations` | `0084` | `custom` |
   | `0087_expiry_policy_writer_schema_create` | `0085` | PR #7 |

   A shift of two keeps every dependency intact and frees no gaps. Integration tests that name migration files by number must be updated with the renames, for example `receiving-lot-groups.integration.test.ts`, which targets `0077_receiving_lot_groups.sql`.
3. **Merge order:**
   - `bam`'s 14 commits (CIPL work) into the chosen integration line;
   - then `custom` and `v1` into each other;
   - then the `boardui-docs`/`phase-1` work.

   Apply the renames in one commit on the integration line, and have every other branch merge from it rather than renaming independently.
4. **Hosted catch-up (P3 step 4), only after a dry run on a copy of hosted:**
   - apply the §3.2 gaps in chain order, with `0036` per D7;
   - then the renumbered tail;
   - then rebuild `supabase_migrations.schema_migrations` to list exactly what is applied.

   Several gap files create policies that later files also touch, so each must be checked against hosted's current state, not assumed idempotent.
5. **Retire the stale branches** (`main` at `0053`, `track-*`, etc.) as sources of migrations.

## 6. Decisions needed (Product Owner)

1. **Integration line.**
   - `v1` is furthest ahead (73 commits past the fork, with `boardui-docs`/`phase-1` built on it).
   - `custom` has 7 commits of its own since the 2026-12-10 shared base.
   - Recommendation: `v1` as the integration line, with `custom` merged into it. Either works if one is named.
2. **Approve the block renumber in §5.2.**
3. **Approve the hosted catch-up approach in §5.4**, including a dry run on a Supabase branch or a restored copy first.
4. **Freeze hand edits to hosted** and decide what to do with the hand-inserted `dashboard.customize` row: keep it and let the renumbered `0086` adopt it via its `ON CONFLICT`, or delete it.
