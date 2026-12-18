# Proposed Amendment — First-Use AI Data Disclosure

Status: Superseded for initial internal pilot by the approved 2026-12-16 concise AI notice amendment; retained as decision history
Date: 2026-12-16
Applies to: `requirements.md` R4/R6, `design.md` §§3/6/7/8, `tasks.md` §§1/6/7

This earlier proposal captured a broader disclosure and approval scope. The
internal pilot now uses the narrower, approved v1 notice described in
`amendment-openrouter-provider.md` and the latest revision-log entry. Full
Terms/Privacy and detailed account-level logging policy remain future work.

## Requirements delta

Add to R4 and R6:

1. Before the first provider-bound request for a user, the system SHALL show a
   distinct AI disclosure identifying the assistant as AI and explaining the
   categories of user prompt, relevant conversation context, and
   permission-scoped records that may be sent to the configured provider.
2. The disclosure SHALL state only provider, routing, region, retention,
   training/data-use, and application logging facts verified against the
   approved live configuration and policy. It SHALL link to the approved
   detailed AI/privacy information.
3. The server SHALL require a recorded acknowledgment for the currently
   approved disclosure version before sending any prompt, context, or
   retrieved record to a model provider. A stale or unavailable disclosure or
   a failed acknowledgment write SHALL fail closed for AI requests.
4. The user SHALL have a clear **Continue without the assistant** path. It
   SHALL leave unrelated WIMS work available; declining or dismissing the
   disclosure SHALL NOT send data or block non-AI workflows.
5. Material provider, routing, region, data-use, or retention changes SHALL
   require a newly approved disclosure version and acknowledgment before the
   next provider-bound request.
6. The existing read-only, scoped, online-only AI boundary remains in force.
   AI requests are never queued offline and the disclosure does not appear
   automatically during an active scanner loop.

Whether acknowledgment alone is sufficient or a separate opt-in is needed,
the persisted effect of declining, and the material-change threshold remain
open Product/Legal/Security decisions.

## Design delta

Extend the request flow in §3 so a first request is held locally until the
server confirms acknowledgment of the current disclosure version. No provider
call or retrieval that is destined for the provider may occur before that
confirmation. Record the acknowledgment using the canonical acceptance
contract from `01`/`02`; do not invent a chatbot-specific acceptance table.

Show the disclosure at first use of the assistant, not at general sign-in.
Identify the provider or routing arrangement and link to full approved
information. Present **Continue without the assistant** as an equally clear
non-AI path. Unavailable/stale content or a failed write blocks only the AI
request and leaves the rest of WIMS usable. Preserve the existing scanner
focus and active workflow behavior in §7.

The disclosure copy must be sourced from organization-approved policy and
verified provider configuration. It must not imply that provider data
retention is the same as WIMS transcript retention; §4 and §6's existing
history/privacy contracts remain unchanged unless separately amended.

## Tasks delta

Add the following gates and verification to `tasks.md`:

- Reconcile the currently conflicting provider/privacy status: §1 still has
  unchecked route/retention/training decisions, while Sign-off says those
  decisions are resolved. Record route-specific provider, model, eligible
  regions, retention, training/data-use, support access, and application
  logging facts in the revision log before disclosure wording is approved.
- Approve the canonical immutable document version and append-only
  acknowledgment contract in `01`, plus creation/read authorization and
  self-only RLS in `02`.
- Confirm any required `04` provider/runtime logging and retention contracts.
- Implement first-use gating and prove no prompt/context/retrieved record or
  provider request occurs before server-confirmed current acknowledgment.
- Verify changed/stale versions require acknowledgment again; unavailable
  content or write failure blocks only AI; continue-without-assistant works;
  non-AI navigation and scanner workflows remain usable.
- Review the relevant current Apple HIG topics for Generative AI, Privacy,
  Onboarding, and Accessibility; record how principles are translated to
  accessible web behavior without claiming Apple-platform conformance.
- Apply Impeccable Operate guidance and the WIMS design system: compact
  contextual disclosure, clear hierarchy and choice, existing tokens and
  controls, keyboard/screen-reader support, and scanner-safe focus.
- Add unit, server integration, RLS, and Playwright coverage for request
  suppression, replay/concurrency, stale versions, provider failure, and
  non-AI continuation.

## Dependencies and blockers

- Provider route and data handling must be verified before any factual
  disclosure text is written or sensitive WIMS content is sent. The existing
  OpenRouter amendment's ZDR/data-policy conditions remain applicable.
- Organization-approved AI/privacy disclosure text and decision on
  acknowledgment versus opt-in are required.
- Existing-user applicability, retention/access policy, and version-change
  threshold require explicit approval.
- Product/Operations, Technical, Security/Privacy, and the organization's
  designated legal approver must review the full three-document Spec 15 set.

## Approval record

- Product/Operations: Approved by User in conversation, 2026-12-16
- Technical: Collective sign-off confirmed by User in conversation, 2026-12-16
- Security/Privacy: Collective sign-off confirmed by User in conversation, 2026-12-16
- Organization legal/content approval: Pending

The later internal-pilot decision supersedes blockers in this proposal that
require full Terms/Privacy publication, full account-level provider facts, or
approval of the full three-document set before internal chatbot use. Current
implementation still requires the system-seeded concise notice and a
server-recorded acknowledgment before retrieval or provider-bound payload
construction; missing, stale, or unverifiable notice state blocks AI only.
