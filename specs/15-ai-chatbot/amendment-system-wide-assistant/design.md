# Spec 15 Amendment Proposal — System-Wide Assistant Design

Status: Approved
Date: 2026-12-18

## 1. Dependencies and ownership

Depends on Approved Specs 01–05, existing Spec 15 contracts, and each source
feature's approved requirements/design/tasks before its adapter is enabled.
Owning specs retain authority over canonical data, permissions, validation,
workflows, and mutations. This amendment adds no schema or tables; it reads
only owner-approved projections over canonical records such as
`wrr_documents`, `wrr_items`, `lots`,
`lot_location_balances`, `inventory_transactions`, `pick_lists`, and
`wrr_inspection_logs`.

## 2. Existing behavior and target

Current v1 has eight typed tools for stock, lot detail, item/organization info,
recent transactions, low stock, pending work, and analytics. It combines those
projections with the versioned knowledge corpus. The chat route currently
declines a provider call if no authorized evidence was found. There is no
general diagnostic tool or arbitrary data query.

The target retains that safe evidence boundary while adding source-owned
adapters incrementally for every approved module. “Whole-system” means every
enabled module has a supported knowledge and/or live-data contract; the UI
must identify modules that are not enabled yet.

## 3. Request architecture

1. Authenticate and resolve all current roles, effective additive grants,
   scoped resources, page-family context, and current disclosure acceptance.
2. Convert the question into a bounded set of approved intents and typed
   adapter parameters. The model may help interpret natural language, but the
   server validates every proposed adapter name and parameter against its
   registry and the caller's effective grants.
3. Retrieve permission-filtered help documents and execute only the matching
   source-owned query adapters under user-bound RLS. Do not retrieve an entire
   page or serialize arbitrary client-provided records.
4. Provide the model a minimized, labeled evidence bundle. It may summarize,
   compare, and reason over these records; it may not invent missing values or
   select a mutation.
5. Validate the structured answer, evidence references, certainty labels, and
   links before returning. Source links reauthorize when opened.

If provider models do not reliably support tool calling, retain deterministic
server-side intent routing and use the model only for evidence synthesis. The
model must never execute a query directly.

## 4. Adapter catalog and permission strategy

Add adapter families by owner and workflow: master data; receiving and WRR;
inventory, lot history, inspection, and transfers; approvals; pick/dispatch
and outgoing; documents; VMI billing and Trading pricing; reports; settings
and user-access explanation; imports; and sanitized service/workflow health.
Each adapter requires an owner-approved field set, capability mapping, scope
rules, maximum rows/time range, source link, freshness semantics, and test
contract. This is a coverage plan, not permission to read all tables.

Resolve a user's effective access as the additive union defined by Spec 02.
Filter adapters and fields independently by grant and scope on every request.
Do not introduce active-role selection. Persona is presentation-only: it can
prefer brief floor wording or administrator terminology, while tools remain
based on grants. The current floor-first precedence is a UI-policy question in
requirements Open Question 3.

Financial projections require `reporting.financial_read` (and any future
approved feature-specific capability); no role name alone bypasses that
boundary. Security/provider diagnostics require specifically approved
capabilities. Do not invent capability strings; any needed addition requires
Spec 02 amendment and RLS changes before adapter implementation.

## 5. Troubleshooting and certainty

Troubleshooting uses the same adapter registry as ordinary questions plus a
separately gated diagnostics catalog. An issue such as a stuck WRR can combine
the current WRR state, authorized validation findings, recent source events,
and safe service-health signals. The response labels:

- **Observed:** directly present in a cited projection.
- **Likely cause:** an inference supported by cited observations.
- **Unverified:** a plausible cause that available evidence cannot confirm.
- **Next step:** an authorized screen or human reviewer; no chat action.

Diagnostics must not expose raw stack traces, tokens, passwords, raw SQL, full
request bodies, or cross-user logs. General RBAC membership is not sufficient
for security-event access. If no approved diagnostic projection supports the
question, return an unable-to-verify answer and a safe handoff.

## 6. RAG and evidence policy

Maintain the approved, versioned, access-labeled knowledge corpus for workflow
and policy explanations. Use structured projections—not embeddings—as the
source of current protected records. No global vector index over protected live
records. Operational facts cite the structured source and as-of time; help
claims cite the approved document and version. If documentation and current
records conflict, records govern live state while the answer identifies the
disagreement.

## 7. Imports

Import assistance remains an optional, separate suggestion service. Parsers
and deterministic validation remain authoritative. The chatbot may explain
current import findings only through an authorized projection; it cannot accept
or persist a suggestion. Existing import controls remain the only acceptance
path, with human review and server revalidation.

## 8. Tables and data ownership

No new table is proposed. Existing source tables remain owned by their specs;
the assistant consumes narrow projections. If future durable diagnostic or
audit state is proposed, its owning spec must define schema, RLS, retention, and
approval before implementation.

## 9. Offline behavior

Every assistant action is Tier 2 and online-only per Spec 03: opening the
assistant, submitting a question, retrieving evidence, running diagnostic
queries, or opening a source link. No request is queued; cached answers are
clearly stale and cannot answer a new question. Existing disclosure, provider,
rate-limit, data-minimization, no-fallback, and transcript-retention contracts
remain unchanged unless separately approved.

## 10. Rollout

1. Establish a module coverage matrix and confirm no owner boundary is missing.
2. Add high-value operational adapters (receiving, approvals, inventory,
   transfers/inspection, pick/dispatch, documents) with capability/RLS tests.
3. Add reports and financial projections under explicit field-level gates.
4. Add narrowly scoped troubleshooting evidence; start with workflow
   diagnostics, then add sanitized infrastructure health only after Spec 04
   approves source, capabilities, and retention.
5. Enable each module only after source-owner review, denial tests, citations,
   privacy review, and operator documentation.

### 10.1 Coverage inventory (implementation status at amendment approval)

“Existing” means a typed v1 adapter is present; it does not waive the new
source-owner review, field audit, denial tests, or citation verification.
“Planned” means help/RAG may explain the workflow, but no live-data coverage is
claimed until the adapter is reviewed and enabled.

As of 2026-12-18, the versioned help corpus contains 23 approved workflow
entries across receiving, approvals, inventory, pick/dispatch, transfers and
inspection, documents, imports, RBAC, profile/settings, offline behavior,
notifications, and financial definitions. Retrieval uses bounded lexical
ranking with WIMS-domain synonym expansion; it is not an embedding index. Live
records continue to use typed RLS-bound projections, never embeddings.

| Module / source owner | Allowed question family | Existing typed adapter | Grant and scope boundary | Current live-data status |
|---|---|---|---|---|
| Master inventory, lots, item enrollment / Specs 01, 05 | Stock, lot, item facts | `get_stock_levels`, `get_lot_detail`, `get_item_info`, `get_low_stock_items`, `get_recent_transactions` | Existing inventory/lots/items/reporting grants; RLS and VMI party-flow limits apply | Existing; per-adapter review remains required |
| Organizations / Specs 01, 05 | Party/organization facts | `get_party_info` | `parties.read` globally or assigned-party document/list grants; party users themselves remain excluded from assistant | Existing, subject to exact projection review |
| Receiving and WRR / Spec 07 | Expected line details and quantities recorded on committed pallet manifests | `getWrrStatus`; `get_pending_items` remains a generic queue | `receiving.view` global; WRR and pallet-content RLS | Routed. Review confirmed expected vs committed-to-storage semantics; no total-arrival/discrepancy claim |
| Approvals / Specs 02, 09, 15 | Own FIFO override request/history status; pending review queue | `getApprovalStatus` | `fifo_override.request` for own history (including own archived rows); `fifo_override.approve` for pending, non-self, non-archived queue; RLS remains final boundary | Routed after RBAC/source-contract review; requester/reviewer visibility remains separate |
| Transfers and inspection / Specs 01, 11 | Transfer status/line quantities and inspection case status | `getTransferStatus`, `getInspectionStatus` | `transfer.view` global; inspection also allows `inspection.perform` per RLS; `inspection.resolve` alone cannot read cases | Routed with bounded status projections; no inspection evidence/disposition explanation |
| Pick lists, dispatch, outgoing / Specs 08, 19 | Pick-list status and recorded line allocations | `getPickListStatus`; `get_pending_items` is generic | `pick_list.read` global; parent/line RLS; no dispatch scheduling capability implied | Routed as allocation status only; quantities do not imply dispatch/delivery. Spec 19 excluded |
| Generated documents / Specs 04, 15 | Document type/status/time metadata | `getDocumentStatus` | `documents.read`; financial document types additionally filtered on `reporting.financial_read`; artifact paths/content never returned | Routed as RLS-visible metadata only; no document IDs, paths, URLs, or contents |
| Reports and analytics / Spec 16 | Nonfinancial summaries and approved reports | `get_analytics_summary`, `get_low_stock_items` | `reporting.read` or assigned-party `reporting.party_read`; financial fields require `reporting.financial_read` | Existing limited coverage; additional reports planned |
| VMI billing and Trading pricing / Specs 12, 13 | VMI period billing totals; current Trading rate-card sell price and separately gated internal cost/margin | `get_vmi_billing_facts`, `get_trading_price_facts` | `reporting.financial_read`; Trading additionally requires `trading_policies.read`; cost/margin fields additionally require `trading_prices.read_internal`; user-bound RLS | Routed; decimal values remain strings; VMI period totals are snapshots and Trading price is the final rate-card sell price |
| Locations and settings/user access / Specs 02, 05, 21 | Location configuration; explain caller's own active roles/effective grants | `getLocationStatus`, `getMyAccess` | `locations.read`; own access summary uses current server authorization context only | Routed; occupancy and other users' grants are excluded |
| UBoT migration / Spec 24 | Recent batch status and bounded source/exception counts | `get_migration_status` | Active Administrator plus `parties.manage`, `items.manage`, and `locations.manage`; fresh grant check and user-bound RLS, matching the migration screen gate | Routed; max 10 batches; only status, flow, opening date, source-row count, and blocking/warning/open exception counts; no IDs, filenames, row content, messages, notes, hashes, or paths. CIPL/DRA/bulk item flows remain help-only |
| Service health, security events / Specs 02, 04 | Troubleshooting and diagnostics | None | Deferred: no new capability or raw logs; requires approved source, fields, capability, retention, and RLS | Not enabled; infrastructure/security diagnostics require separate spec approval |
| Party portal / Spec 22 | External party questions | None | Party audience prohibited | Excluded |
| Dispatch scheduling/delivery tracking / Spec 19 | Scheduling and delivery status | None | Deferred by project decision | Excluded |

The matrix records current coverage, not blanket access. Each adapter uses a
bounded projection, fresh grant check, source link, and user-bound RLS. Modules
without an approved live projection remain help-only or explicitly deferred.

## 11. Verification and HIG guidance

Testing layers: Vitest for intent and evidence contracts; server integration
and real Postgres for RLS and multi-role unions; Playwright for grounded chat,
source links, uncertainty, and staff workflows; manual security/privacy review
for diagnostics. This proposal does not claim these tests have passed.

For any assistant-surface redesign, review the current Apple HIG topics
relevant to accessibility, feedback, privacy, and information presentation
before implementation. Translate applicable guidance into accessible web
patterns; do not claim Apple-platform conformance. Preserve the approved WIMS
mobile/floor design contract.
