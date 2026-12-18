# Spec 15 Amendment Proposal — System-Wide Permission-Aware Assistant

Status: Approved
Date: 2026-12-18

## 1. Purpose and scope

Expand the internal staff assistant from its current eight-tool pilot into a
system-wide, read-only WIMS assistant. It should answer approved help questions,
explain live records, and analyze troubleshooting questions from permission-
scoped evidence, even when no help document directly answers the question.
The user’s effective permissions remain authoritative for every request.

This amendment extends `specs/15-ai-chatbot/requirements.md`; it does not
replace the existing provider, privacy, disclosure, online-only, and no-mutation
contracts. The approved design already has hybrid knowledge and structured
retrieval, but the existing implementation has a bounded eight-tool registry
and refuses WIMS answers when no authorized evidence is available.

## 2. Dependencies

Depends on Approved Specs 01 (canonical records), 02 (additive RBAC grants and
RLS), 03 (Tier 2 online-only behavior), 04 (provider and monitoring), 05
(assistant surface), and the owning feature contracts for 06–16, 18, 20–24, and
other modules selected for rollout. A source module must not be exposed until
its owner has an approved query contract, capability, scope path, and RLS
verification. System diagnostics additionally depend on 04's monitoring and
logging policy and any approval needed for sanitized error telemetry.

## 3. User stories and requirements

### R1. Whole-system coverage

- WHEN an authenticated internal user asks about a WIMS module, THE SYSTEM
  SHALL retrieve only the approved help content and live data projections for
  that module that the user's effective grants permit, SO THAT the assistant
  can explain the system without becoming a general database interface.
- WHEN a module has no approved assistant adapter, THE SYSTEM SHALL say the
  information is not available through the assistant and link to the owning
  screen where possible, SO THAT it does not guess or imply full coverage.

### R2. Multi-role authorization

- WHEN a user has multiple active roles, THE SYSTEM SHALL calculate access from
  the current additive union of those roles' effective grants and scopes, SO
  THAT legitimate combined responsibilities are supported.
- WHEN a role or grant changes, THE SYSTEM SHALL apply that change on the next
  request and SHALL NOT use a persona label, page context, conversation, or
  cached answer to expand access.
- Persona and page context MAY shape answer length and terminology only; they
  SHALL NOT grant, remove, or substitute for capabilities.

### R3. Evidence-grounded answers and analysis

- WHEN an answer concerns WIMS policy or workflow, THE SYSTEM SHALL cite
  approved, versioned knowledge sources where available.
- WHEN an answer concerns current or historical WIMS records, THE SYSTEM SHALL
  retrieve an authorized projection, identify source and freshness, and
  distinguish facts from inference.
- WHEN a troubleshooting question has no matching help document but authorized
  diagnostic evidence is available, THE SYSTEM SHALL analyze that evidence and
  label observed facts, likely explanations, and unverified possibilities
  separately.
- WHEN evidence is absent, stale, contradictory, or outside scope, THE SYSTEM
  SHALL identify the limitation and request a useful reference or direct the
  user to the owning workflow; it SHALL NOT fabricate a cause.

### R4. Scoped diagnostic coverage

- WHEN an authorized user asks why an operation is blocked, delayed, rejected,
  or inconsistent, THE SYSTEM MAY retrieve approved workflow state, validation
  outcomes, sanitized operational events, or service-health projections
  relevant to that question.
- Diagnostic projections SHALL expose only explicitly approved fields and
  retention windows. They SHALL exclude credentials, tokens, raw prompts,
  unrelated personal data, sensitive stack traces, and another user's records.
- Access to security events, provider telemetry, or infrastructure diagnostics
  SHALL require separately approved capabilities; general Administrator role
  membership alone SHALL NOT bypass those gates.

### R5. Bounded tool contract

- All retrieval SHALL use named, typed, read-only adapters owned by the source
  feature. The model SHALL NOT receive arbitrary SQL, a service-role connection,
  generic table access, or a broad log-search endpoint.
- Every adapter SHALL recheck the current session, capability, party/flow
  scope, and RLS. Only required fields and bounded result counts may be sent to
  the provider.
- Sources SHALL be linked through normal authorization and indicate an as-of
  time for live or historical facts where relevant.

### R6. Read-only and consequential actions

- The assistant MAY explain next steps, summarize validation results, and
  recommend a destination workflow.
- It SHALL NOT create, approve, commit, allocate, receive, dispatch, transfer,
  inspect, price, change access, or modify records through chat.
- Every import suggestion remains optional, visible, individually reviewable,
  and accepted only through its existing authorized UI and deterministic
  validation. Import AI SHALL NOT become an automatic default.

### R7. Coverage and safe denial

- Tool availability SHALL be derived from current effective grants, not a
  hard-coded single role. Persona priority may remain a presentation rule, but
  a user with multiple roles SHALL retain the union of tools their grants
  permit.
- Party / Organization Portal users remain out of scope under the 2026-12-16
  internal-only amendment unless a future approved change reverses that decision.
- Errors and empty results SHALL not reveal whether an inaccessible record
  exists.

## 4. Acceptance criteria

- A multi-role user receives the union of allowed tools and no ungranted tool.
- Removing one grant or role changes access on the next request without stale
  conversation context restoring access.
- Each enabled module can answer representative help and live-state questions
  with source links and freshness metadata.
- A troubleshooting question can receive evidence-based analysis without a
  matching document when authorized diagnostic projections support it.
- No answer exposes protected records, unapproved telemetry, secrets, or
  unrelated user data.
- No chatbot request can mutate business or access-control state.
- Import assistance remains opt-in and suggestion-only.

## 5. Out of scope

- Arbitrary SQL, unrestricted log search, a service-role data path, or global
  embeddings over protected live records.
- Chat-driven writes, approvals, imports, inventory operations, or settings
  changes.
- Party-user assistant access, external web search, model training on WIMS
  data, and offline model inference.
- Claims that the assistant covers a module before its source contract and
  permission tests are approved.

## 6. Resolved rollout decisions and implementation gates

- Coverage target: every implemented, approved internal staff module. Spec 19
  remains deferred and Spec 22 party-portal assistant access remains excluded
  under the 2026-12-16 decision. Modules without an approved live adapter may
  provide approved help guidance, but the assistant must identify that live
  data lookup is unavailable. “Whole-system coverage” is complete only when
  the coverage matrix has no unreviewed active staff modules.
- Initial troubleshooting evidence is limited to owner-approved workflow
  records, deterministic validation results, and sanitized events exposed by
  those feature adapters. General infrastructure, provider, security-event,
  and raw application-log access is excluded until Specs 02 and 04 approve its
  capability, fields, retention, and data path.
- Answer style follows the current task/page context and floor scan state.
  Multiple roles continue to contribute their full grant union; no active-role
  selector or persona-based permission restriction is introduced.
- Each source owner defines its maximum history range, result count, and
  freshness contract. No adapter may return an unbounded history or log query.
- The approved OpenRouter route, first-use disclosure, data minimization,
  retention, rate-limit, online-only, and no-mutation contracts remain in
  force. New diagnostic data classes require a privacy review before release.

The user's 2026-12-18 instruction to plan and implement the system-wide,
permission-gated assistant approves this scope. Separate Specs 02/04 approval
remains a hard gate for infrastructure/security diagnostics and any new
capability strings.
