-- Run with `supabase test db` after local migrations.
BEGIN;
SELECT plan(10);
SELECT has_column('public', 'pallet_pick_allocations', 'cartons_damaged', 'pick allocation records damaged cartons');
SELECT has_column('public', 'pallet_pick_allocations', 'inspection_case_id', 'damaged allocation links an inspection case');
SELECT has_column('public', 'inspection_cases', 'child_pallet_id', 'outbound inspection retains child pallet lineage');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conrelid = 'public.inspection_cases'::regclass
    AND conname = 'inspection_cases_outbound_links'
), 'outbound cases require their pick, source, child pallet, and held quantity links');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conrelid = 'public.pallet_pick_allocations'::regclass
    AND conname = 'pallet_pick_allocation_damage_links'
), 'damaged allocations require inspection and child pallet links');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_indexes
  WHERE schemaname = 'public' AND indexname = 'inspection_cases_pick_allocation_unique'
), 'only one inspection case can be linked to a source allocation');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_indexes
  WHERE schemaname = 'public' AND indexname = 'pallet_location_allocations_inspection_case_unique'
), 'inspection child pallet placement cannot be duplicated');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_trigger
  WHERE tgrelid = 'public.pallet_location_allocations'::regclass
    AND tgname = 'pallet_location_allocation_guard' AND NOT tgisinternal
), 'inspection pallet placement uses the immutable allocation guard');
SELECT ok((SELECT pg_get_constraintdef(oid) LIKE '%inspection_disposition%'
  FROM pg_constraint WHERE conrelid = 'public.pallet_events'::regclass
    AND conname = 'pallet_events_type_check'), 'pallet event constraint permits supervisor disposition events');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'inspection_cases'
    AND policyname = 'inspection_cases_select'
), 'outbound inspection reads remain behind a named RLS policy');
SELECT * FROM finish();
ROLLBACK;
