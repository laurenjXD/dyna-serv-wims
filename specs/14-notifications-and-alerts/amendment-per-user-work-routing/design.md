# Per-user workflow notification routing — Design

Status: Approved

## Dependencies and ownership

Depends on Spec 14 and its existing requirements/design/tasks; Spec 02 for dynamic RBAC, capability and party/flow scope; Spec 04 for durable outbox/jobs; Spec 05 for shell inbox; and source workflow contracts in Specs 07, 08, 09, 10, 11 and 13. No new capability identifier is introduced here. Source features own event truth and assignment semantics; Spec 14 owns routing and notification presentation.

## Recommended recipient model

Treat notification recipients as a query over **effective grants**, not role names. Effective grants are the additive union of the user's currently active role assignments and each role's canonical `role_permissions` rows, intersected with current party/flow scopes. Evaluate at event processing time, using the same server-side authorization helpers/policies used to protect the source resource. Do not maintain a second notification-specific role mapping.

Each event carries one routing mode:

```text
capability_audience(required resource/action, source scope)
assigned_user(user_id, required resource/action, source scope)
```

For `capability_audience`, enumerate users with a current matching grant and scope, then reauthorize against the exact source record. For `assigned_user`, first require the assigned identity to be active, then apply the same capability and exact-record scope checks. A custom role works automatically if it grants the canonical capability; a role name has no routing significance.

Use the source record's party and `flow_type` as the scope context. Global grants may qualify within their defined authority; assigned-party grants must match the exact party/flow using Spec 02 semantics. Null flow is not a wildcard for Supplies. Do not trust event-supplied recipient IDs or scope fields without validating them against the authoritative source record.

## Workflow application

| Work | Routing | Authority / guard |
|---|---|---|
| Pending approval | Capability audience for the exact approval type's decision action; exclude requester and any actor barred by Spec 09 | Spec 09 pending approval record and current target version/scope |
| Receiving | Named assignee when source state records one; otherwise capability audience for the specific actionable receiving task | Spec 07 receiving/inspection task state and capabilities |
| Pick | Named assignee if the pick workflow explicitly records one; otherwise capability audience for executable pick work | Specs 08/10 pick-list and commitment state |
| Dispatch | Named assignee if explicitly recorded; otherwise capability audience for currently executable dispatch work | Spec 08 dispatch state/capability. No Spec 19 scheduling semantics |

The initial contracts use capability audiences because these records have no
assignee field:

| Source transition | Category / source type | Required capability | Safe destination |
|---|---|---|---|
| Spec 07 `createWrr` commits a new `staged_pending_arrival` record | `receiving_pending` / `receiving` | `receiving.confirm` (global) | `/receiving` |
| Spec 08 pick-list commitment commits a new list as `allocated` | `pick_pending` / `inventory` | `pick_list.execute` (global) | `/inventory` |
| Spec 08 `completeExactPick` commits `allocated` → `picked` | `dispatch_pending` / `dispatch` | `dispatch.execute` (global) | `/outgoing` |
| Spec 11 opens a quarantine-linked inbound inspection case | `quarantine` / `inventory` (deduped by linked WRR item) | `inspection.resolve` (global) | `/inventory` |

Categories and source references are unique per recipient. The body is generic
and contains no protected resource details. Queue pages requery current state
and enforce their normal capability checks, so a stale notice cannot authorize
or complete work. Do not issue dispatch notices from a mere pick-list draft or
before the `picked` transition commits.

The exact initial event names, capabilities, and transitions are recorded in
the approved source-spec addenda for Specs 07, 08, and 09. None of these
workflows currently records an individual assignee, so pending queue work is
routed to its authorized capability audience. No creator or last actor is
inferred to be the assignee.

## Event and idempotency contract

Use Spec 04's `service_jobs` as the durable outbox; do not add a parallel
queue table. Database triggers insert a versioned `notification.route` service
job in the same transaction as these source events: pending approval request,
new staged WRR, new allocated pick list, allocated→picked transition, and new
inbound quarantine inspection case. Payloads contain only category, required
capability, safe template text, source reference, flow context, and the actor
to exclude. Stable idempotency keys are `notification.route:{category}:{source
type}:{source id}`. The 0132 recipient/source unique index prevents duplicate
effects on worker retries.

The worker claims jobs atomically under the Spec 04 lease contract, parses the
versioned payload, refetches authoritative source state, and suppresses events
whose source is no longer actionable. It resolves current effective global
capability grants, inserts per-recipient notices, then acknowledges the job
only when the lease owner still matches. Failure returns the job to retry with
a bounded exponential delay and sanitized error code; exhausted jobs become
failed for authorized operational review. A scheduled Supabase Edge relay
invokes the internal worker route; successful source actions may also request
an immediate bounded drain, while the scheduled relay remains recovery.

The application worker contract is `runNotificationOutboxBatch(deps, limit?)`
in `lib/notifications/outbox-worker.ts`. Injected dependencies are `claim`,
`isSourceActionable`, `resolveRecipients`, `insertNotifications`, `complete`,
`retry`, and `fail`. It returns counts for claimed, delivered, suppressed,
retried, and failed jobs. This boundary lets unit tests exercise worker
consistency and retry behavior without pretending mocked SQL verifies the
database lease or trigger behavior.

Idempotency is per source event, recipient, and category. Reassignment creates
a new event only when a source later adds an authoritative assignee; retries
retain the original key.

Pending reminders, if later enabled, must be scheduled from explicit event/age policy and deduped by source version + recipient + reminder window. This amendment does not choose reminder frequency or add a scheduler policy.

## Lifecycle and stale work

Before dispatch, confirm the source record is still pending/actionable and the assignment/version still matches. On reassignment or terminal transition, mark prior actionable notices superseded/expired according to the existing lifecycle model. On open, refetch source and authorize again. A notification is never a reservation, approval, claim, or workflow command.

For the initial queue transitions above, the producer expires the prior
category/source notice when receiving starts or is cancelled, when a pick list
becomes picked, and when dispatch completes. Expired notices remain stored for
history but are excluded from the active notification list and unread count.
Resolving an inbound inspection case expires its quarantine notice by the
linked `wrr_item` source ID.

## Security, privacy, and load

Perform candidate enumeration server-side with bounded batches; do not expose candidate lists to clients. Reuse canonical RBAC resolution and source RLS/authorization; no client filtering or role-key branching. Record suppression reason codes without sensitive body data. Large audiences may be coalesced only after product/source approval and must preserve individual authorization and useful per-user links. Preferences cannot broaden recipients.

## Follow-up boundaries

- If a source adds a person-specific assignee, amend that source contract before routing directly to the assignee.
- No reminder cadence or audience batching is enabled by this amendment.
- Per-approval decision capability and requester/self-approval exclusion are defined by the Spec 09 policy registry.
- The scheduled relay remains inactive until Vault contains
  `notification_outbox_trigger_url` and
  `notification_outbox_trigger_auth_token`, the Edge Function is deployed with
  `NOTIFICATION_OUTBOX_TRIGGER_SECRET`, `NOTIFICATION_OUTBOX_APP_BASE_URL`, and
  `NOTIFICATION_OUTBOX_SHARED_SECRET`, and the internal app route has the same
  `NOTIFICATION_OUTBOX_SHARED_SECRET`. The migration is applied through the
  release process; this implementation does not apply it to a hosted database.

The approved source contracts above are implemented by transactional database
triggers. Their payload contains generic text and queue references only; the
worker resolves current capability holders and confirms each source remains
actionable before inserting a notice. No individual assignee field was added.
