# Per-user workflow notification routing — Requirements

Status: Approved
Date: 2026-12-18

## Purpose

Extend Spec 14 so durable workflow notices reach the correct people under the current dynamic RBAC model. Cover capability-eligible approval reviewers and users specifically assigned receiving, picking, dispatch, or other actionable work. Notifications remain advisory; the source workflow owns status and actions.

## Requirements

1. Resolve eligible recipients from the current additive union of active role grants, canonical capability, scope-kind, party assignment, and flow scope. Never branch on role key or assume a named role such as `supervisor`.
2. Each event contract declares the required resource/action capability, source record and version, party/flow context when applicable, recipient mode, safe link, dedupe key, and producer owner.
3. Support two explicit recipient modes:
   - **Capability audience:** notify every currently authorized user who can perform the relevant action on that exact record. For approvals, use the approval type's actual decision capability and request scope as defined by Spec 09/02.
   - **Named assignee:** notify the current assigned user only if that user still has the required capability and scope for the record. Assignment alone never grants access.
4. If the source workflow has no explicit assignee, use a capability audience. Do not invent individual ownership from a role label. A future “claim work” contract may establish an assignee, but notification delivery itself does not claim work.
5. Resolve authorization at dispatch and recheck before opening the source link/action. Revoked, inactive, ambiguous, or stale assignments suppress delivery or render a safe unavailable state without leaking source details.
6. Re-evaluate pending-work notices from authoritative workflow state. Withdraw, expire, or supersede stale notices when work is completed, reassigned, cancelled, or no longer actionable; do not imply completion from read state.
7. Deduplicate per source event/version, recipient, category, and channel. Reassignment may notify the new eligible assignee; it must not repeatedly notify unchanged recipients on retries.
8. Batch or summarize large capability audiences where the owning workflow approves it; preserve per-user access checks and actionable links. Never create a global broadcast that exposes protected metadata.
9. User preferences may control optional channels/categories only after authorization. Mandatory operational notices remain available in-app under Spec 14 policy.
10. Initial workflow coverage to contract: pending approvals; receiving tasks/exception follow-up; pick work; dispatch work; quarantine disposition review. Each producer must be approved by its source feature and use its authoritative pending/assignment state. Spec 19 remains deferred; this amendment does not add dispatch scheduling or delivery tracking.
11. Initial pending-work events are capability-audience notices: `createWrr` commits a new `staged_pending_arrival` record → `receiving.confirm`; a pick list commits in `allocated` → `pick_list.execute`; `completeExactPick` commits `allocated` → `picked` → `dispatch.execute`. These action capabilities are global in the current Spec 02 catalog. The source queue remains authoritative; no creator/actor is treated as assignee.
12. Use categories `receiving_pending`, `pick_pending`, and `dispatch_pending`; the body contains no party/item/quantity details and directs the user to the workflow queue. Deduplicate by category + source record + recipient. When opened, the target queue reloads current pending state and applies its normal authorization.
13. Quarantine disposition notices route to the current `inspection.resolve` global capability audience, use a generic body, and link to Master Inventory inspection work.
14. Existing low-stock alerts route to current `inventory.read` global capability holders; supervisors are default grantees, but role names never determine delivery.
15. Audit recipient resolution outcome (eligible, suppressed, reason code), event/correlation IDs, and delivery lifecycle without storing unnecessary protected payloads.

## Acceptance criteria

- A custom role grant can qualify a user without any role-name-specific notification code.
- A capability-audience event reaches all and only currently eligible users within its party/flow scope.
- A named-assignee event reaches its assignee only when current capability and scope also allow access.
- Reassignment, revocation, completion, retries, and duplicate/out-of-order events do not produce stale, unauthorized, or duplicate actionable notices.
- Notification receipt/read state never changes approval, receiving, pick, dispatch, inventory, or assignment state.
- A missing assignment source is handled as a capability audience only where the event contract explicitly permits that mode; otherwise it is suppressed and diagnosed.

## Sign-off

- Product Owner: User, explicit approval in conversation, 2026-12-18.
- Second approver: System standing approval convention, 2026-12-18.
