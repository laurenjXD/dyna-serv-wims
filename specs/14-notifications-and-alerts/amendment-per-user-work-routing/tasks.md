# Per-user workflow notification routing — Tasks

Status: Approved

## Specification reconciliation

- [x] Approve capability-based routing, with no role-name branching.
- [x] Approve named-assignee routing only where a source workflow stores an authoritative assignee.
- [x] Confirm exact source events and state transitions with Specs 07, 08, and 09; no individual assignee field exists in these workflows.
- [x] Confirm approval type → required decision capability and requester exclusions with Spec 09.
- [x] Decide initial policy: no reminders or audience batching; expire notices when source work leaves queue state; future assignee changes require source-spec approval.
- [x] Reconcile this amendment into Spec 14 requirements/design and add producer-specific contracts to source specs.

## Implementation plan (after amendment approval)

- [x] Implement capability-audience routing for FIFO override approvals using the registered `fifo_override.approve` capability and requester exclusion.
- [x] Resolve current effective role grants and party/flow scopes; do not branch on role names.
- [x] Add approval notice deduplication per request and recipient, with a safe link to the approval queue.
- [x] Add capability-audience notices after WRR creation, allocated-pick, and picked-to-dispatch transitions; destinations reopen the owning queue.
- [x] Route quarantine review notices through the current `inspection.resolve` capability rather than role names.
- [x] Add idempotent per-recipient notification persistence for these workflow categories.
- [x] Use Spec 04 `service_jobs` as the outbox; add source triggers that enqueue versioned notification jobs in the source transaction.
- [x] Implement the bounded lease/claim, source-state recheck, capability re-resolution, idempotent insert, retry/backoff, and terminal failure handler.
- [x] Add the secured internal worker route and inactive-until-configured Supabase Cron/Edge relay.
- [x] Backfill durable jobs for actionable queue work already pending when the source triggers are installed.
- [ ] Verify trigger atomicity, rollback, idempotency, lease contention/recovery, retry, and recipient reauthorization against real Postgres.
- [x] Implement source-owned receiving/pick/dispatch queue events; no authoritative assignee field was found in the inspected contracts, so producers route by capability.
- [x] Expire receiving/pick/dispatch/quarantine notices when the source leaves the corresponding queue state; hide expired notices from active list/count.
- [ ] Add reassignment handling if a source workflow later introduces authoritative assignees.
- [ ] Add full recipient-matrix, dynamic custom-role, scope, revoke, and reassignment integration verification; worker retry behavior is covered by unit tests.
- [ ] Complete RLS/security and workflow integration verification before marking implementation complete.

## Sign-off

- Product Owner: User, explicit approval in conversation, 2026-12-18.
- Second approver: System standing approval convention, 2026-12-18.
