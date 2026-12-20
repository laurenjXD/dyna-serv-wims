# Spec 06 Amendment — Organization Email Composer Design

Status: Approved
Date: 2026-12-18
Product Owner approval: User — “we approve, proceed implementing, use our agents and apple's hig.” — 2026-12-18
Technical Lead approval: User — same approval statement — 2026-12-18

## Scope

This amendment supersedes only the v1 Contact Party composer scope in Spec 06 §5a after approval. The Organization detail action becomes a Gmail-familiar transactional composer, not a mailbox. Preserve the Dyna-Serv design system, office-first density, responsive mobile layout, and server-owned recipient resolution.

## Interaction contract

- Opening the composer focuses the subject or message field and announces the dialog title. Focus remains within the modal; Escape and the close control follow one consistent draft-preserving close behavior; closing restores focus to the launcher.
- Header identifies the Organization, primary email address, and “From Dyna-Serv Operations.” The primary recipient is read-only. CC is disclosed on demand. Subject and message are editable.
- A template selector may prefill the subject/message. If the user edited either field, selecting a template opens a confirmation with an explicit “Replace message” action; only confirmed replacement overwrites the subject/message. Otherwise retain the current draft.
- Attachments appear as removable chips with filename and size. Reject unsupported or oversized files before submission, preserve valid fields on error, and expose field-associated feedback.
- Compose and preview controls remain keyboard accessible. Preview content is isolated and has an accessible title; status labels do not rely on color alone.
- The primary action says “Send email” while idle and gives an accurate pending label while submitting. On confirmed enqueue, show “Email queued for sending to [Organization]” and explain that delivery status may update later. Do not say “delivered” from the enqueue response.
- Validation, enqueue failure, and provider delivery states remain distinct. Delivery status is shown only from an authoritative Spec 04 source.

## Durable sending and privacy

The UI invokes a server action that resolves the Organization and primary recipient server-side, authorizes existing `parties.manage` (no new capability), validates CC/attachments, and submits through an adapter/lifecycle implemented according to approved Spec 04 §12/§14. Spec 04 defines a greenfield durable pipeline; implementation must build the approved adapter and lifecycle rather than assume an existing adapter/schema. The pipeline owns idempotency, delivery actor and correlation, asynchronous retry, provider IDs, delivery status, and retention. The UI action must not invoke Resend directly; no separate direct-Resend path may be added.

Allowed attachment types are PDF, PNG, JPEG, and XLSX. Enforce 10 MiB per file, no more than 5 files, and 20 MiB aggregate. Check extension, declared MIME type, and detected content type; reject mismatches. The server repeats all checks and is authoritative. If retry semantics require staged attachment bytes, use protected temporary storage with opaque references and access restricted to the delivery worker. Delete temporary objects on terminal delivery status or expiry, whichever comes first; expiry cleanup must run even if callbacks fail.

Drafts remain in memory only and are not persisted locally or remotely. On close, if unsent content exists, ask the user to confirm discarding it; keep the composer open if they choose to continue editing.

## Visual and accessibility guidance

Use familiar email-composition hierarchy: recipient, subject, message, then secondary formatting/attachment actions. Retain WIMS typography, colors, focus styles, and touch targets (minimum 44 CSS px for primary touch controls). Reflow to a single-column composer on narrow screens and keep send/cancel actions reachable without obscuring content. Apply accessible web semantics and announce async status/errors. Apple HIG topics reviewed on 2026-12-18: [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility/) informed focus, readable labels, and status announcements; [Layout](https://developer.apple.com/design/human-interface-guidelines/layout/) informed adaptive reflow and grouping; [Text Fields](https://developer.apple.com/design/human-interface-guidelines/text-fields/) informed persistent labels and editable message hierarchy; [Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons/) informed clear actions and 44 CSS px web touch targets; [Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback/) informed timely queued and delivery states. Translate relevant principles to accessible web patterns while preserving WIMS tokens; do not copy platform-only controls or claim Apple-platform conformance.

## Cross-spec decisions required before implementation

- Spec 04 §12/§14 reviewed: implement the defined greenfield adapter and delivery lifecycle, including actor/correlation, idempotency, retry, status, and retention; do not create a separate direct-Resend path.
- Spec 02 reviewed: retain `parties.manage`; no new capability is needed for CC or attachments. Delivery actor/correlation come from Spec 04's lifecycle.
- Product Owner decisions recorded: confirm before replacing edited content with a selected template; drafts are memory-only and closing with unsent content requires discard confirmation.
