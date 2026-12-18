# Spec 15 Amendment Proposal — System-Wide Assistant Tasks

Status: Approved
Updated: 2026-12-18

## Sign-off

- Product/Operations Lead: User, 2026-12-18 (approved direction: system-wide coverage, additive permission gating, and evidence-based troubleshooting).
- Technical Lead: User/System standing approval convention, 2026-12-18.

## 1. Approve the system-wide contract

- [x] Review requirements §1–§7 and design §1–§10; the Product/Operations
  Lead approved the system-wide direction on 2026-12-18, and Technical Lead
  approval follows the repo's User/System standing convention.
- [x] Resolve requirements §6 rollout decisions: active internal modules only;
  Specs 19 and 22 remain excluded; workflow diagnostics use owner-approved
  records; infrastructure/security diagnostics remain separately gated by
  Specs 02 and 04.
- [x] Confirm existing provider, disclosure, online-only, no-mutation, and
  import-suggestion contracts remain in force.
- [x] No new capability strings are introduced for the first adapter rollout;
  adapters use existing owning-feature grants. Infrastructure/security
  diagnostics remain deferred until any Spec 02/04 amendment is approved.

## 2. Build the source coverage matrix

- [x] Map each approved module to owner, intents, typed adapter, capability,
  scope, field projection, result limits, source links, freshness, and tests.
- [x] Mark unsupported/deferred modules visibly; do not imply full coverage.
- [x] Obtain source-owner/RBAC reviews for enabled adapter projections; retain
  no-source/no-capability modules as help-only or deferred.

## 3. Implement multi-role-safe routing and retrieval

- [x] Derive allowed adapters from the current additive grant union per
  requirements §3.2 / design §4; do not add an active-role selector.
- [x] Add bounded intent/parameter validation; prohibit arbitrary SQL, generic
  tables, service-role queries, and model-selected writes.
- [x] Add feature-owned adapters for the supported live modules in rollout
  order from design §10, with
  minimized projections, normal RLS, and reauthorization at source links.
- [x] Keep financial fields separately gated; security events and operational diagnostics
  separately capability-gated.

## 4. Add evidence-based troubleshooting

- [x] Define supported workflow-status projections and safe source fields per
  owning spec.
- [x] Add observed / inferred / unverified response labels and source/as-of
  citations per requirements §3.3 / design §5.
- [ ] Add sanitized infrastructure-health adapter only after Spec 04 approves
  data source, fields, access capability, and retention.
- [ ] Add a route-level test proving unsupported/no-evidence questions return
  a safe unable-to-verify answer without unsupported provider claims.

## 5. Preserve import and assistant boundaries

- [x] Verify import AI remains opt-in, suggestion-only, human-reviewed, and
  deterministically revalidated per requirements §3.6 / design §7.
- [x] Verify the chatbot cannot accept import suggestions or invoke any
  business mutation.
- [ ] Preserve first-use disclosure, provider allowlist, ZDR/data-collection
  denial/no-fallback, redaction, quotas, Tier 2 behavior, and transcript policy.

## 6. Testing and review

- [x] Vitest: deterministic intent classification, additive adapter
  authorization, caller-only access summary, knowledge permission filtering,
  and no-query denial without grants (24 tests passed).
- [ ] Vitest: response envelope evidence labels, citation index validation,
  truncation language, and uncertainty handling.
- [ ] Real Postgres/server integration: RLS, party/flow scope, financial and
  diagnostic field gates, role/grant revocation, and no service-role bypass.
- [ ] Playwright: module questions, multi-role responses, source links, no-data
  behavior, prompt injection, outage, offline, disclosure, accessibility, and
  scanner-focus preservation.
- [ ] Manual source-owner, security, privacy, and diagnostic-log review.
- [x] UI/permission design reviewed by the read-only RBAC/RLS reviewer; no
  application-layer-only authorization was proposed. Per-adapter owner review,
  security/privacy checks, and verification remain implementation gates.

## 7. First implementation tranche (2026-12-18)

- [x] Add and route typed, bounded read-only adapters for WRR/committed pallet
  contents, FIFO approvals, transfers, inspection status, pick-list status,
  document metadata, and location configuration. They use fresh grants and
  user-bound RLS.
- [x] Add caller-only effective-access explanation and additive permission
  registry entries. Add response safeguards for expected-vs-actual,
  allocation-vs-dispatch, financial document types, and truncated results.
- [x] Complete receiving projection review and approval permission/archive
  history review; verify the transfer query against its local RLS migration.
- [x] Complete receiving, approval, transfer, pick-list, inspection, location,
  and document projection reviews; add unit denial and routing tests.
- [ ] Add real-Postgres RLS/role-revocation tests and Playwright citation/source
  tests before deployment. Imports remain help-only pending source-contract
  review; access settings remain caller-only.
- [ ] Do not enable infrastructure/security diagnostics until the required
  Specs 02/04 amendments and data-source approvals are in place.

## 8. Financial source adapters (2026-12-18)

- [x] Add bounded VMI billing-period and Trading rate-card projections using
  existing user-bound RLS sources and current grants.
- [x] Require `reporting.financial_read`; Trading also requires
  `trading_policies.read`; query internal cost/margin fields only when
  `trading_prices.read_internal` is present.
- [x] Keep currency and price values as exact decimal strings; preserve the
  owning Specs 12/13 pricing semantics and source links.
- [x] Reviewer confirmed VMI RLS grants global financial access (or own-party
  statement access, which this office-only tool does not use) and Trading
  policy RLS requires `trading_policies.read`.
- [x] Focused projection/authorization tests pass (3 tests).

## 9. UBoT migration status projection (2026-12-18)

- [x] Reuse the existing staging tables and migration screen authorization:
  active Administrator plus `parties.manage`, `items.manage`, and
  `locations.manage`; every query remains user-bound under RLS.
- [x] Expose at most 10 batch summaries with only status, flow, opening date,
  source-row count, and blocking/warning/open exception counts. No batch IDs,
  filenames, paths, source-row values, exception text, hashes, or notes reach
  the model.
- [x] Keep CIPL/DRA/bulk item import status help-only because no equivalent
  server-owned current batch projection was verified.
- [x] Import projection reviewer confirmed the existing migration screen
  applies this stricter gate and the database RLS policy remains final.
- [ ] Add real-Postgres RLS and role-revocation coverage for the new summary.
