# Spec 06 Amendment — Organization Email Composer Tasks

Status: Approved
Date: 2026-12-18

Product Owner approval: User — “we approve, proceed implementing, use our agents and apple's hig.” — 2026-12-18
Technical Lead approval: User — same approval statement — 2026-12-18

## Gate

Implement the greenfield durable email adapter and lifecycle required by approved Spec 04 §12/§14; do not assume an existing adapter or add a separate direct-Resend path. Keep the UI action off direct Resend.

## Approval and contract tasks

- [x] Product Owner approval of Gmail-familiar composer scope and permitted features — recorded 2026-12-18.
- [x] Technical Lead approval of implementation and accessibility contract — recorded 2026-12-18.
- [x] Review Spec 04 §12/§14: it defines a greenfield durable pipeline; implementation must add the adapter/lifecycle with idempotency, delivery actor/correlation, retry, status, and retention.
- [x] Review Spec 02: existing `parties.manage` remains the authorization boundary; no new capability is introduced. Delivery actor/correlation are owned by Spec 04.
- [x] Resolve template changes: if subject/message were edited, require explicit “Replace message” confirmation before overwrite.
- [x] Resolve draft handling: drafts stay in memory; closing with unsent content prompts to confirm discard.
- [x] Reconcile this amendment's requirements, design, and tasks; Product Owner and Technical Lead approval is recorded above.

## Implementation tasks — gated

- [x] Replace direct Resend invocation with Spec 04's durable email-delivery adapter; preserve server-resolved primary recipient and `parties.manage` enforcement.
- [x] Implement Gmail-familiar responsive composer within WIMS design tokens, including recipient, CC disclosure, subject, message, templates, preview, and approved attachment handling.
- [x] Implement modal focus containment, initial/restored focus, Escape behavior, keyboard access, and accessible announcements for enqueue/error states.
- [x] Distinguish queued, sent, delivered, bounced/failed, and unavailable states using only authoritative pipeline evidence; do not overstate success.
- [x] Preserve entered content after validation or enqueue failure; do not persist attachment bytes in browser storage.
- [x] Enforce PDF, PNG, JPEG, and XLSX allowlist, 10 MiB per file, 5-file maximum, and 20 MiB aggregate on the server; if temporary retry storage is needed, delete it at terminal delivery status or expiry, with cleanup independent of provider callbacks.
- [x] Add focused tests for server-side recipient resolution, enqueue result semantics, idempotency, validation, attachments, worker auth/retry, webhook signature verification, modal interaction, and queue wording.
- [x] Complete design-system review and cross-spec verification before marking implementation done.

Hosted reconciliation on 2026-12-18 confirmed migrations 0146–0150 are recorded in the linked Supabase project and their delivery schema/functions are present. The isolated automated real-Postgres migration verification remains outstanding; focused migration tests verify SQL contracts only. The `email-delivery-worker` cron job is still disabled, its relay Edge Function is not deployed, and the trigger Vault secrets are absent. Do not describe the hosted schema as unapplied. Enable delivery only after the server/provider configuration, relay deployment, and matching Vault credentials are in place.
