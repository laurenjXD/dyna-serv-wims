# Spec 06 Amendment — Organization Email Composer Requirements

Status: Approved
Date: 2026-12-18
Product Owner approval: User — “we approve, proceed implementing, use our agents and apple's hig.” — 2026-12-18
Technical Lead approval: User — same approval statement — 2026-12-18

## Purpose

Replace the minimal Contact Party notification trigger with a staff-facing transactional email composer in the Organization detail view. The interaction may use familiar conventions from Gmail (recipient row, subject, message area, CC disclosure, attachment chips, compose/preview controls), while retaining Dyna-Serv WIMS branding and its approved web design system. It must not present itself as a personal mailbox or imply that the sender's personal email account is used.

## Requirements

1. The action SHALL remain visible only to users authorized by `parties.manage`; server authorization remains authoritative.
2. The recipient SHALL be resolved from the current Organization row on the server. Client input SHALL NOT choose or override the primary recipient.
3. The user MAY edit the subject and message, add validated CC recipients, and attach permitted files. Allowed types SHALL be PDF, PNG, JPEG, and XLSX. Each file SHALL be at most 10 MiB; at most 5 files and 20 MiB aggregate SHALL be accepted. Validate type, size, count, and aggregate size on both client and server; server validation is authoritative.
4. The composer SHALL clearly identify the Organization recipient and the Dyna-Serv Operations sender identity. It SHALL identify itself as a server-sent operational email, not a personal mailbox message.
5. Sending SHALL enqueue a durable `email_deliveries` record through the adapter and lifecycle implemented according to approved Spec 04 §12/§14. Spec 04 defines a greenfield durable pipeline; implementation SHALL create that approved adapter/lifecycle, not assume it already exists. The UI action SHALL NOT call Resend directly, and no separate direct-Resend path SHALL be added.
6. Immediate feedback SHALL distinguish queued/accepted-for-processing from delivered. The UI SHALL NOT claim delivery until an authoritative provider status confirms it.
7. Failures SHALL preserve entered content and attachments where practical, identify the next safe action, and distinguish validation errors from service unavailability. A service failure SHALL not be represented as successful enqueue.
8. The modal SHALL support keyboard operation, initial focus, contained focus, Escape behavior, focus restoration, and screen-reader announcement of errors and confirmed enqueue outcomes. Closing with unsent content SHALL request confirmation before discarding it.
9. Draft persistence SHALL be reviewed for privacy and shared-device exposure. The implementation SHALL not persist attachment contents in browser storage. Protected temporary storage may be used only when needed for retries; temporary objects SHALL be deleted when delivery reaches a terminal state or the configured expiry is reached, whichever comes first. The server SHALL enforce cleanup and expiry.
10. Marketing/campaign sending, inbox/thread history, personal mailbox integration, arbitrary recipient entry, and tracking pixels/open-click tracking remain out of scope.

## Implementation contract

- Implement the durable adapter and delivery lifecycle defined by approved Spec 04 §12/§14; it is a greenfield pipeline, so do not assume an adapter or schema already exists.
- The UI action SHALL enqueue through that pipeline and SHALL NOT call Resend directly. Do not add a separate direct-Resend send path.
- Retain Spec 02's existing `parties.manage` capability; no new capability is introduced. Delivery actor and correlation are owned by Spec 04's lifecycle.
- This amendment is Approved. Implementation and verification tasks remain tracked in `tasks.md`.
