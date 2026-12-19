# Services & Infrastructure — Design

Status: Approved
Updated: 2026-08-05

Depends on:

- `specs/00-steering/product.md`
- `specs/00-steering/tech.md`
- `specs/00-steering/structure.md`
- `specs/00-steering/testing.md`
- `specs/01-core-data-model/requirements.md`
- `specs/01-core-data-model/design.md`
- `specs/02-rbac-roles/requirements.md`
- `specs/02-rbac-roles/design.md`
- `specs/03-offline-mode-and-client-storage/` for offline reconciliation boundaries
- `specs/04-services-and-infrastructure/requirements.md`

## 1. Architecture decision

The application is one Next.js 15 deployment on Vercel backed by one Supabase project per remote environment. Supabase provides PostgreSQL, Auth, Storage, Realtime, Edge Functions, and Cron. Drizzle owns schema definitions and trusted typed SQL. Resend, Upstash, and Sentry provide email, rate limiting, and monitoring.

v1 background work uses PostgreSQL-backed jobs/outbox records processed by Supabase Edge Functions and scheduled by Supabase Cron/`pg_cron`. BullMQ is deferred because it requires a continuously running worker service not otherwise present in the locked Vercel + Supabase deployment topology.

User-scoped database access defaults to the Supabase SSR session client/Data API so the caller JWT reaches RLS without connection-local identity manipulation. Drizzle uses Supabase's transaction pooler for trusted server-side runtime transactions and a direct connection for migrations. A user-scoped Drizzle transaction wrapper is permitted only after real-Postgres verification proves transaction-local role/JWT claims are safe through the selected pooler mode.

## 2. System context

```mermaid
flowchart TB
    U[Warehouse, supervisor, admin, and party users]
    V[Vercel: Next.js 15]
    SA[Supabase Auth]
    SD[Supabase Data API + PostgreSQL/RLS]
    SS[Supabase Storage]
    SR[Supabase Realtime]
    SE[Supabase Edge Functions]
    SC[Supabase Cron / pg_cron]
    RV[Resend API + SMTP]
    UR[Upstash Redis]
    SN[Sentry]

    U -->|HTTPS| V
    V -->|session validation| SA
    V -->|user-scoped JWT requests| SD
    V -->|trusted pooled SQL| SD
    V -->|signed/private object access| SS
    U <-->|scoped subscriptions| SR
    V -->|transactional email| RV
    SA -->|custom SMTP| RV
    V -->|rate-limit checks| UR
    V -->|errors/traces| SN
    SC -->|scheduled invocation| SE
    SE -->|claim jobs / update state| SD
    SE -->|email and external calls| RV
    SE -->|errors/traces| SN
```

## 3. Foundational schema touchpoints

This spec does not redefine feature-domain tables. Infrastructure protects, backs up, migrates, observes, or links files/jobs to the following tables from `01-core-data-model`:

| Core table | Infrastructure concern |
|---|---|
| `parties` and `party_roles` | RLS, migration, backup, and party-scoped file/email references. |
| `items` and `item_categories` | Migration, backup, RLS, and critical query monitoring. |
| `locations` | Migration, backup, and floor-critical availability. |
| `lots` | Critical inventory integrity, backup/recovery, and job idempotency references. |
| `wrr_documents` and `wrr_items` | CIPL Storage linkage, email/job references, backup, and recovery. |
| `wrr_inspection_logs` | Protected evidence-file linkage and notification jobs. |
| `inventory_transactions` | Immutable critical ledger, backup/RPO, and correlation. |
| `forex_rates` | Scheduled/manual data operation and monitoring. |
| `pick_lists` and `pick_list_items` | Generated document linkage and background work. |

RBAC tables proposed by spec `02` are also migrated, backed up, and queried through the same protected access paths. Infrastructure-owned operational records reference domain resources by `(resource_type, resource_id)` unless an owning feature requires a strict foreign key.

## 4. Service responsibilities

| Service | Authoritative responsibility | Explicit non-responsibility |
|---|---|---|
| Vercel | Next.js builds, immutable previews/releases, Node/Edge execution, custom domain. | Durable jobs, database backups, permanent logs. |
| Supabase PostgreSQL | Domain state, authorization state, ledgers, jobs/outbox, durable service records. | Large binary object contents. |
| Supabase Auth | Identity, passwords, invitations/recovery, sessions/tokens. | Application roles and party scope. |
| Supabase Storage | Private CIPL/evidence/document/label objects. | Business metadata authority and database backup. |
| Supabase Realtime | Authorized update signals. | Durable workflow state or guaranteed event delivery. |
| Supabase Edge Functions | Short background/external-service handlers. | Unbounded jobs or persistent workers. |
| Supabase Cron | UTC schedules and recovery sweeps. | Complex workflow state by itself. |
| Drizzle | Schema definitions and trusted typed server SQL. | Browser database access or automatic user identity propagation. |
| Resend | Auth SMTP and application email delivery. | Durable business audit or workflow state. |
| Upstash | Distributed rate-limit counters/analytics. | Authorization, locking inventory, or durable queues. |
| Sentry | Error/performance diagnosis and alerting. | Business audit, secrets storage, or raw document capture. |

## 5. Environment topology

### 5.1 Environment matrix

| Concern | Local | CI/test | Staging/preview | Production |
|---|---|---|---|---|
| Next.js | Local Node process | Test/build runner | Vercel Preview or staging deployment | Vercel Production |
| PostgreSQL/Auth/Storage | Supabase CLI local stack | Ephemeral Supabase/Postgres | Dedicated staging Supabase project; optional isolated branch per PR | Dedicated production Supabase project |
| Data | Synthetic seed | Synthetic fixtures | Synthetic/UAT data; no unsanitized production copy | Production data |
| Resend | Test recipient/domain or mocked adapter | Mock/fake transport except contract test | Staging sender and restricted recipients | Verified production senders |
| Upstash | Development database or in-memory adapter for unit tests | Isolated test database/mock | Staging database | Production database |
| Sentry | Disabled or local debug | Test DSN only for integration check | `staging`/`preview` environment | `production` environment |
| Access | Developer machine | CI service identity | Vercel Deployment Protection | Application Auth/RBAC |

### 5.2 Remote environment baseline

Use two persistent Supabase projects:

- Staging: schema rehearsal, integration/UAT, nonproduction Auth/email/webhook testing.
- Production: live warehouse operations only.

Supabase Branching is a plan-dependent enhancement. When available, each relevant PR may receive an isolated schema branch with synthetic seed data. Without Branching, PR database tests run against an ephemeral local/CI stack; arbitrary PRs do not push schema to shared staging.

### 5.3 Region selection

Vercel Functions, Supabase, Upstash, and Sentry/Resend processing shall use the nearest supported provider region to the Philippine warehouse, subject to vendor availability and legal requirements. The selected region pair is documented before provisioning and load-tested from the warehouse network; cross-region calls are measured rather than assumed acceptable. If providers offer different nearby regions, the pair with the lowest measured end-to-end latency for floor scan and Auth/RLS requests wins, while data-processing constraints remain authoritative.

### 5.4 Pre-launch domain policy

Until production launch, local, preview, staging, Auth callbacks, and Resend sender identities may use provider-assigned or temporary restricted domains. Production remains blocked until a dedicated custom HTTPS application domain, approved Auth redirect allowlist, and verified Resend sender domain are configured; temporary provider domains must never be promoted as the production identity.

## 6. Repository and configuration layout

Expected infrastructure-owned paths:

```text
/app/api/health
/app/api/webhooks/resend
/lib/config
/lib/db
/lib/supabase
/lib/email
/lib/rate-limit
/lib/jobs
/lib/observability
/supabase/config.toml
/supabase/migrations
/supabase/functions
/tests/integration/infrastructure
/tests/e2e/infrastructure
```

The exact implementation paths are finalized in `tasks.md` after the project scaffold is approved. Feature-specific code remains in its feature area and imports these shared boundaries.

### 6.1 Configuration validation

`lib/config` provides separate validated server and client schemas:

- Client schema contains only allowlisted public values.
- Server schema contains secrets and private endpoints.
- Production validation rejects local URLs, placeholder secrets, staging project references, and malformed domains.
- Test validation permits deterministic fake values only under the test environment.
- Code reads configuration through the validated module rather than scattered `process.env` calls.

### 6.2 Environment variable inventory

Names are proposed and may be aligned with generated vendor defaults during implementation.

| Variable | Browser? | Purpose |
|---|---:|---|
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical environment application URL. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Public Supabase key; RLS remains mandatory. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Narrow server administration and trusted jobs. |
| `DATABASE_URL_RUNTIME` | No | Supavisor transaction-pooler URL for serverless Drizzle runtime. |
| `DATABASE_URL_DIRECT` | No | Direct/session connection for migrations and approved tools. |
| `RESEND_API_KEY` | No | Application transactional email. |
| `RESEND_FROM_AUTH` | No | Auth sender identity. |
| `RESEND_FROM_OPERATIONS` | No | Operational sender identity. |
| `RESEND_WEBHOOK_SECRET` | No | Webhook signature verification. |
| `UPSTASH_REDIS_REST_URL` | No | Upstash REST endpoint. |
| `UPSTASH_REDIS_REST_TOKEN` | No | Upstash credential. |
| `RATE_LIMIT_IDENTIFIER_SECRET` | No | HMAC key for privacy-preserving identifiers. |
| `NEXT_PUBLIC_SENTRY_DSN` | Yes | Client reporting endpoint; contains no authority. |
| `SENTRY_DSN` | No | Server/Edge reporting endpoint if separately configured. |
| `SENTRY_AUTH_TOKEN` | Build only | Source-map/release upload. |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Build/server | Release configuration. |
| `JOB_INVOKE_SECRET` | No | Authenticates scheduled worker invocation where required. |

Supabase Edge Function secrets live in Supabase's secret management; cron-invocation values live in Supabase Vault. Provider personal access tokens used by CI are CI secrets, not application runtime variables.

## 7. Next.js and Vercel runtime design

### 7.1 Runtime selection

- Default every server route/action to Node.js.
- Use Edge only for lightweight, verified-compatible concerns such as routing middleware.
- Do not initialize Drizzle TCP clients, Resend administration, or service-role clients in browser or Edge bundles.
- Keep server-only modules marked/imported so accidental client inclusion fails the build.

### 7.2 Server Action and Route Handler boundary

Every mutation performs, in order:

1. Parse request and establish correlation ID.
2. Validate origin/CSRF expectations and session.
3. Apply endpoint-specific rate limit where required.
4. Validate input with the approved schema validator.
5. Resolve RBAC capability/scope.
6. Execute an idempotent or transaction-protected business operation.
7. Enqueue follow-up outbox/jobs in the same transaction when applicable.
8. Emit redacted telemetry and return a typed response.

Server Actions are not trusted merely because Next.js generated their endpoint.

### 7.3 Deployment protection

- Enable Vercel Standard Protection for preview/deployment URLs.
- E2E automation uses a dedicated protection-bypass secret stored only in CI where necessary.
- Do not embed bypass secrets in preview links, browser code, or test snapshots.
- Production application access remains controlled by Supabase Auth/RBAC unless a separate network restriction is approved.

### 7.4 Security headers

The baseline policy includes:

- `Strict-Transport-Security` on production after HTTPS/domain validation.
- `Content-Security-Policy` with explicit Supabase, Sentry, and required asset/connect origins.
- `frame-ancestors 'none'` unless an approved embedding use case exists.
- `X-Content-Type-Options: nosniff`.
- restrictive `Referrer-Policy`.
- `Permissions-Policy` allowing camera only on scanner/capture routes that require it.

CSP starts in report-only mode in staging, then enforcement is promoted after violations are resolved. Nonces/hashes are used where required; broad `unsafe-*` directives require documented justification.

## 8. Database access architecture

### 8.1 Four access paths

| Path | Client | Connection | Use |
|---|---|---|---|
| User RLS | Supabase SSR session client/Data API | HTTPS/stateless | Default protected user reads/writes and RPC calls. |
| Trusted runtime SQL | Drizzle | Supavisor transaction pooler, prepared statements disabled | Server-only transactions/jobs that deliberately run with trusted privilege. |
| Verified user Drizzle | Drizzle transaction wrapper | Supavisor transaction pooler | Optional only after identity-isolation integration tests. |
| Migration/admin | Supabase CLI/Drizzle tooling/approved SQL tools | Direct or session connection | Schema deployment, dump/restore, controlled administration. |

### 8.2 Why the Data API is the default RLS path

The Supabase session client forwards the user JWT through the supported API path, where `auth.uid()` and RLS evaluate the caller. It avoids stale pooled TCP identity and serverless connection-resume problems. It also makes an absent user identity fail closed.

Drizzle remains authoritative for schema/types and is used where server-side transactional SQL is required. If a feature needs both user identity and complex SQL, prefer a reviewed PostgreSQL function invoked through the user session client. A direct user-scoped Drizzle wrapper is an optimization/escape hatch, not the starting assumption.

### 8.3 Runtime Drizzle settings

- Use the transaction-pooler endpoint intended for serverless traffic.
- Disable prepared statements because transaction pooling does not support them reliably.
- Keep client/pool size small and explicitly bounded per function instance.
- Apply connection, statement, lock, and idle-in-transaction timeouts.
- Detect stale connections before high-value transactions or recycle on connection timeout.
- Retry only safe/idempotent operations for classified transient failures.

### 8.4 Migration connection

Migrations use `DATABASE_URL_DIRECT` or the approved session endpoint. Runtime code never receives this variable in browser or Edge contexts. CI migration identities receive schema-change privilege but are isolated by environment.

### 8.6 Operation-category access path decision matrix

Every operation is assigned one of the four paths from Section 8.1. The following table records the decision per operation category so feature specs can reference it without re-litigating the boundary.

| Operation category | Required path | Notes |
|---|---|---|
| Protected user reads (party data, lots, location balances, pick lists) | User RLS — Supabase Data API | Caller JWT propagated automatically; absent identity fails closed under RLS. |
| Protected user writes (WRR confirmation, scan observation, approval decision) | User RLS — Supabase Data API (Server Action or Route Handler) | RLS enforces party/role scope as defined in spec `02`. |
| Trusted server-only mutations (job handler, PDF generation, admin invite, email dispatch) | Trusted runtime SQL — Drizzle via transaction pooler (service role) | Explicit server context; user JWT unavailable or inappropriate. |
| Cross-resource aggregations requiring privilege beyond any single user's scope (inventory sweeps, cron-triggered reconciliation) | Trusted runtime SQL — Drizzle via transaction pooler (service role) | No single user RLS row covers the full scope; service-role operation must be narrowly justified. |
| Compound user-scoped SQL where complex SQL and user identity are both required | Reviewed PostgreSQL function invoked via Data API (user session) | Keeps RLS while using complex SQL; avoids the unverified user-Drizzle wrapper. |
| User-scoped Drizzle transaction (escape hatch for approved cases) | Verified user Drizzle — Drizzle with transaction-local role/claims | Only after real-Postgres identity-isolation tests pass per Section 8.1 and Section 23 item 9. |
| Schema migrations and DDL | Migration/admin — Drizzle CLI / Supabase CLI via direct connection | Requires DDL privilege; isolated from runtime pool; `DATABASE_URL_DIRECT` only. |

No operation category may use the service-role path unless it is explicitly listed here or documented as a justified exception in the relevant feature spec's design section.

### 8.5 Migration discipline

- Migrations are sequential, immutable after merge/application, and one concern per file.
- No routine remote Dashboard schema changes.
- CI starts from an empty database and applies every migration.
- Staging applies first and runs real-Postgres tests.
- Production migration runs once under a deployment lock.
- Breaking changes use expand/migrate/contract across releases.
- Rollback defaults to app rollback plus database forward-fix; destructive down migrations are not run automatically.

## 9. Supabase Auth design

### 9.1 SSR clients

Create three explicit Supabase boundaries:

- Browser client for safe user-session operations and Realtime.
- Server session client that reads/writes Auth cookies through supported Next.js APIs.
- Server admin client containing the service-role key, imported only by narrow administration/job modules.

The server validates the user through Supabase Auth before constructing the RBAC context. Cookie presence alone is not authentication proof.

### 9.2 Auth configuration

- Disable public signup.
- Configure exact production site URL.
- Allowlist local and approved preview/staging callback URLs; avoid broad wildcard callbacks where possible.
- Configure invitation, recovery, and email-change templates.
- Use Resend custom SMTP for production.
- Set a 24-hour session duration with refresh enabled; revoke sessions on deactivation. MFA is optional in v1, while administrators are encouraged to enroll where the provider supports it.
- Enable leaked-password protection and document the optional-MFA enrollment/recovery path before launch.

### 9.3 Admin operations

Invitation, deactivation, and session revocation execute through a server-only service after RBAC authorization. Service-role calls carry a correlation ID and produce durable RBAC security events. Generic public responses prevent account enumeration.

## 10. Supabase Storage design

### 10.1 Bucket plan

| Bucket | Document types stored | Access |
|---|---|---|
| `cipl-documents` | Vendor CIPL/packing list references uploaded at receiving. | Private; WRR/resource scope. |
| `inspection-evidence` | Damage/mismatch/non-conformance photos and binary evidence files. | Private; stricter inspection/admin scope. |
| `generated-documents` | WRR PDFs, pick-list PDFs, acknowledgement-receipt PDFs, and scheduled/exported reports. | Private; source document scope. |
| `barcode-labels` | Generated barcode label assets (per-lot, per-item). | Private by default; operational capability. |
| `branding-assets` | Facility logo and any future brand mark rendered on generated documents and screen headers. **Branding only** — this is not a general-purpose public bucket, and any further public bucket requires its own Product Owner decision on its own merits. | **Public read, authenticated write** — confirmed by the Product Owner 2026-12-12; see §10.5.2. |

The five document types tracked through infrastructure are: **WRR** (`wrr_documents`), **pick list** (`pick_lists`), **acknowledgement receipt** (linked to `pick_lists` at dispatch), **inspection evidence** (linked to `wrr_inspection_logs` or outbound inspection records), and **reports** (generated by spec `16`). Each type is assigned to exactly one bucket above. **Protected** content never moves to a public bucket for convenience.

**Branding assets are a sixth category and are deliberately not a tracked document type.** A logo is not generated from, linked to, or authorized against any source record: it belongs to the `general` key of `system_settings`, not to a WRR, pick list, inspection log, or report. Because every rule in §10.2 and §10.3 — server-generated path from a resource UUID, signed URL issued only after authorizing the source record, database linkage recorded on the owning feature record — assumes a source record that a branding asset does not have, it could not be fitted into any of the four existing buckets without weakening those rules for the documents that do need them. That is precisely why it gets a bucket of its own rather than a corner of `generated-documents`. It is also the only candidate in the system for public read; §10.5 records that decision and its conflict with the sentence above.

### 10.2 Object path convention

General form:

```text
<resource-type>/<resource-uuid>/<version-or-object-uuid>/<sanitized-filename>
```

Named paths for each tracked document type:

| Document type | Bucket | Object path pattern |
|---|---|---|
| WRR PDF | `generated-documents` | `wrr-documents/{wrr_id}/{artifact_uuid}/wrr-{wrr_id}.pdf` |
| Pick-list PDF | `generated-documents` | `pick-lists/{pick_list_id}/{artifact_uuid}/pick-list-{pick_list_id}.pdf` |
| Acknowledgement-receipt PDF | `generated-documents` | `acknowledgement-receipts/{pick_list_id}/{artifact_uuid}/receipt-{pick_list_id}.pdf` |
| Inspection evidence file | `inspection-evidence` | `inspection-logs/{log_id}/{evidence_uuid}/{sanitized-filename}` |
| Report PDF/export | `generated-documents` | `reports/{report_type}/{report_id}/report-{report_id}.pdf` |
| CIPL upload | `cipl-documents` | `cipl/{wrr_id}/{upload_uuid}/{sanitized-filename}` |
| Barcode label | `barcode-labels` | `labels/{item_id_or_lot_id}/{label_uuid}/label-{label_uuid}.pdf` |
| Branding asset (facility logo) | `branding-assets` | `branding/general/{asset_uuid}/{sanitized-filename}` |

The branding path keeps the general form's four segments but fills the second one differently, and the difference is intentional rather than an omission. There is no resource UUID to put there: the logo is owned by the `general` settings key, so the second segment is that **settings key name**, a fixed, server-controlled literal — not user input, not a lookup, and not a UUID. If a second settings key ever carries a brand mark, it takes its own literal segment under the same prefix, and the path shape still reads as "which settings key owns this asset". The `asset_uuid` is new on every upload, which makes objects immutable: replacing a logo writes a new object and never overwrites the old bytes, so an in-flight print or PDF render holding the previous path cannot have the image change underneath it. The consequence is that a replaced logo leaves an orphan object behind, and the cleanup expectation is therefore explicit: **on a successful replacement — new object verified and the new path persisted to `system_settings` — the previously referenced object is deleted in the same action**, with failure to delete logged and retried rather than failing the save. Retaining prior logo versions as history is the alternative, and it is not adopted by default; adopting it would require an explicit decision and a record of where the version list lives, because nothing in `system_settings` keeps one today.

All UUIDs in paths are server-generated. `sanitized-filename` strips path separators, control characters, and non-ASCII characters and is truncated to 120 characters. The database stores bucket name, full object path, MIME type, byte size, SHA-256 hash, uploader identity, and creation timestamp on the owning feature record or a linked artifact record. Signed URLs are short-lived (≤ 60 minutes) and generated only after authorizing access to the source record.

### 10.3 Upload flow

1. Authenticate and authorize intended source resource/action.
2. Validate declared MIME, extension, and size.
3. Generate the server-controlled path.
4. Upload directly with a scoped signed upload token or through the server based on size/risk.
5. Verify resulting object metadata/hash and persist source linkage.
6. Record failure/cleanup if either object or database linkage fails.

Arbitrary HTML/script content is not previewed in the app origin. PDF/image preview uses sandboxing/content disposition and CSP. Malware scanning or a restricted allowlist is a production launch decision.

### 10.4 Object lifecycle and recovery

Database backups do not include Storage object contents. A scheduled inventory/export process must copy protected objects and manifests to an approved secondary destination. Restore verifies hashes and source-record links. Retention/deletion jobs are separately authorized and produce an audit record.

### 10.5 Amendment — `branding-assets` bucket for the facility logo (2026-12-11)

#### 10.5.1 Why this amendment exists

`00-steering/settings-page-audit-2026-12-11.md` §5.4 leaves the facility logo as deliberately-not-done work: "Uploads remain data URLs in the settings row, now capped at 512 KB and excluded from the shell's read path. Moving them to a storage bucket needs a bucket, an upload action, and an RLS policy." This spec owns the storage design, and §10.1's bucket list is closed prose — "Each type is assigned to exactly one bucket above" — so a feature may not invent a bucket inline. The bucket therefore has to be described here before any migration is written. This subsection is the description; it writes no migration and no code.

The current state, established by reading the runtime:

| Fact | Where |
|---|---|
| The logo is `printTemplate.logoUrl`, a plain string on the `general` `system_settings` row. | `lib/user-settings/settings-schemas.ts:78` — `z.string().max(4_000_000).optional()` |
| Its default is a `public/` asset path. | `lib/user-settings/defaults.ts:104` — `"/logo-hd.png"` |
| The field already holds three different kinds of value: a base64 `data:` URL from the upload control, a `public/` asset path, or empty. | as above |
| The upload control's helper text tells the administrator uploads are stored with the settings and to stay under 512 KB. | `components/settings/GeneralSettingsForm.tsx:555` |
| `getDocumentTemplate` feeds `logoUrl` to the WRR print/receipt/pre-alert pages, pick-list print and receipt pages, and the SOA detail client. | `lib/documents/document-template.ts` |
| Two PDF routes do not treat `logoUrl` as a URL at all: they strip a leading `/`, `readFile` it from `public/`, fall back to `logo-hd.png`, then `pdf.embedPng`. They cannot render a data-URL logo and silently fall back today. | `app/api/dashboard/inventory-pdf/route.ts:99-105`, `app/api/pick-lists/[pickListId]/receipt/route.ts:126-132` |

That last row is a pre-existing defect, not a new one, and resolving it is part of this move rather than a separate concern: an administrator who uploads a logo today sees it on the HTML print pages and not on those two PDFs, with no message explaining the difference.

#### 10.5.2 Decision — public read, authenticated write (confirmed 2026-12-12)

**Confirmed 2026-12-12 by the Product Owner: public read, authenticated write**, the recommendation below, taken knowingly on the precedent as well as on the asset. The mitigation named in "The risk is the precedent, not the asset" is therefore binding and not optional: the written rule scoping this bucket to branding alone, and requiring any further public bucket to be decided on its own merits, **is now recorded in §10.1's bucket table** rather than left to the migration to remember.

Every bucket in §10.1 is private. A facility logo is the one asset in the system that is not protected content: it is printed on every WRR, pick list, acknowledgement receipt, and SOA that is handed to a vendor or a customer, so its bytes are already distributed outside the warehouse by design.

**Recommendation: public read, authenticated write.** A private bucket means minting a short-lived signed URL on every document render and every PDF generation. A logo's signed URL expiring mid-print — a long-open print preview, a queued PDF job, a re-rendered page — is a real failure mode that produces a document with a broken image and no useful message, and it buys no confidentiality, because the image is on the printed page anyway. Public read also lets the browser and CDN cache one stable URL across every document surface instead of defeating caching with a per-request URL.

**Alternative: private, with ≤ 60-minute signed URLs per §10.2.** This keeps the bucket plan uniform and needs no change to §10.1's prose. It costs a signed-URL mint on every render path listed in §10.5.1, an expiry failure mode on long-lived previews and background PDF jobs with no security benefit, and loss of shared caching.

**The risk is the precedent, not the asset.** The argument above establishes that *this logo* is not sensitive, and that much is not in dispute. It does not establish that *a public bucket* is safe, and the two should not be conflated when the decision is made. What a `public: true` bucket creates is a standing example inside this repository that public buckets are acceptable here — and the next asset proposed for it will be argued by analogy to this one, by someone for whom signing a URL is merely inconvenient. The mitigation, if the Product Owner chooses public, is not a judgement that public is fine: it is that this bucket stays scoped to branding alone, with a written rule in §10.1 that it is not a general-purpose public bucket and that any further public bucket needs its own decision on its own merits. That rule should be added in the same change that sets `public: true`, not afterwards.

**This would be the project's first public bucket**, and it directly contradicts §10.1's existing sentence "Protected content never moves to a public bucket for convenience" unless that sentence is read as what it was meant to say — that *protected* content never does. This amendment narrows the sentence by emphasis only (§10.1 now reads "**Protected** content never moves…"); the substantive choice is the Product Owner's, and it must be made knowingly rather than inherited from an emphasis change. **That confirmation was given on 2026-12-12** (see the head of this subsection); the access mode is resolved and the bucket migration may be written.

#### 10.5.3 Size and MIME constraints

Proposed: a **1 MB** object size cap and an allowlist of **`image/png` and `image/jpeg` only**, enforced on the bucket row and re-validated in the upload action per §10.3 step 2.

The existing 512 KB cap was a symptom, not a policy: it existed because the image lived inside a jsonb row that `getEffectiveGeneralSettings()` re-read on every navigation, so every kilobyte was paid on every page load. That constraint is gone — `lib/user-settings/shell-settings.ts` no longer reads the print template on the shell path. The remaining cost is different and still real: the two PDF routes embed the image bytes per request, so an unbounded file becomes a per-render memory and latency cost on a route that can be invoked repeatedly. 1 MB is generous for a logo at print resolution and bounded for that path.

**SVG is excluded explicitly.** It is an XML document that can carry script and is served to browsers, so it is an XSS vector in any surface that renders it inline, and §10.3's "arbitrary HTML/script content is not previewed in the app origin" rule would otherwise have to be re-litigated per surface. It is also moot for the PDF path: `pdf-lib` embeds PNG and JPEG and nothing else. GIF, WebP, and AVIF are excluded for the same PDF reason — they would render on screen and silently fail to embed, reproducing exactly the split-behaviour defect this amendment is fixing.

#### 10.5.4 Backward compatibility — hard requirement

Existing data-URL logos must keep rendering. There is no forced data migration and no flag day.

`printTemplate.logoUrl` stays a **single string field** and gains a third accepted shape. Consumers resolve it in this documented order:

1. A `branding-assets` storage object path or its resolved URL.
2. An existing `data:` URL (legacy value, still valid).
3. A `public/` asset path such as `/logo-hd.png`.
4. The built-in default.

An existing data-URL logo is rewritten to a storage object **only when an administrator next uploads or saves** a logo; until then it keeps working untouched. The zod bound at `settings-schemas.ts:78` stays permissive enough to accept already-stored data URLs — tightening it would reject rows the system itself wrote — while the upload control writes only storage paths from this point on. The 512 KB helper text in `GeneralSettingsForm.tsx:555` becomes wrong on both the number and the "stored with the settings" claim and must be rewritten per `00-steering/error-message-writing-guide.md`.

`app/api/dashboard/inventory-pdf/route.ts` and `app/api/pick-lists/[pickListId]/receipt/route.ts` **must be amended to resolve all three shapes**, not only `public/` paths. They are the only consumers that would regress, and they are already the only consumers that are wrong today.

#### 10.5.5 RLS policy — and the open question, now closed

**Resolved 2026-12-12: the write capability is `settings.manage`**, defined and seeded by the `02-rbac-roles` amendment signed off the same day. The logo belongs to the General tab's print template, so it takes the General key's capability rather than `settings.security_manage`. The ordering in `02` §F is binding here too: `settings.manage` must be seeded and granted **before** any policy references it, because an unseeded capability string resolves false for everyone, administrators included. Read access is public per §10.5.2 and needs no capability. The paragraph below is retained because its reasoning is why the key is what it is.

The migration mirrors the shape already established by `supabase/migrations/0030_cipl_documents_storage.sql`: insert the bucket row with `on conflict (id) do nothing`, then `create policy` statements on `storage.objects` scoped to `bucket_id = 'branding-assets'`, with a comment noting that `storage.objects` ships with RLS already enabled so the migration adds policies only. Read access follows §10.5.2's confirmed public mode. Insert, update, and delete are gated on `rbac_internal.has_permission('settings', 'manage', 'global')`.

**Which capability is an open question, and it is open because the current write path is incoherent.** `saveGeneralSettings` (`app/(authenticated)/settings/general/actions.ts:64-66`) gates on **`users.read`** — a read capability authorizing a write. The storage policy must not silently copy that, because an RLS policy is the enforcement boundary and copying the mistake there makes it permanent and invisible. This amendment does **not** invent a capability key and present it as settled. The correct capability — a `settings`-scoped write capability defined in `02-rbac-roles`, or an existing administrative one — must be settled first, and the `rbac-rls-reviewer` pass is where that decision gets confirmed against both the policy and `saveGeneralSettings`. Whichever is chosen, the action and the policy must gate on the **same** capability; a bucket an administrator can write but the settings action cannot record, or the reverse, is a half-applied change.

#### 10.5.6 Offline behavior

Uploading or replacing the facility logo is **Tier 2, online-only**. It is a system-configuration write executed by an administrator on a desktop surface, it requires a Storage round-trip plus a `system_settings` write that must both succeed, and it has no floor-capture semantics; per `03-offline-mode-and-client-storage` §5.2 the Tier 1 policy registry must not contain it. Reading the logo for display is not a user action and needs no tiering; offline document surfaces fall back through the resolution order in §10.5.4 to the bundled `public/` default, which is the correct degraded behaviour.

#### 10.5.7 Testing contract

Per `00-steering/testing.md`:

- **Integration against real Postgres** — (1) the `branding-assets` bucket row exists with the stated size cap and MIME allowlist, and the public/private flag matches whatever §10.5.2 is confirmed to; (2) the `storage.objects` policies permit an insert/update/delete by a role holding the confirmed write capability; (3) the same operations are rejected for a role without it, including an authenticated non-administrator; (4) the read path behaves as the confirmed access mode requires.
- **Unit (Vitest)** — the three-shape resolution order in §10.5.4, each shape and the default resolved correctly, with explicit coverage of the legacy `data:` URL fallback and of both PDF routes' resolution of a storage path, a data URL, and a `public/` path.
- **E2E (Playwright)** — an administrator uploads a logo and it appears on a generated document surface; an over-cap or disallowed-MIME file produces the validation message rather than a silent fallback.
- **Manual QA** — not required.

#### 10.5.8 Status of this amendment

**Approved 2026-12-12** (both sign-offs recorded below). The two items that blocked implementation are resolved: the access mode is **public read, authenticated write** (§10.5.2, confirmed by the Product Owner), and the settings-write capability is **`settings.manage`** (§10.5.5), confirmed by the `02-rbac-roles` amendment signed off the same day. `04/tasks.md` Status is unchanged; no migration file or upload action has been written yet. Approval authorizes implementation — it is not a claim that the §10.5.7 testing contract, `db-migration-verifier`, or `rbac-rls-reviewer` have run, and all three remain mandatory. The §10.5.5 rule still binds: the upload action and the `storage.objects` policy gate on the **same** capability.

#### Amendment sign-off

- [x] Technical Lead: Andj ("we both approve"), 2026-12-12.
- [x] Product/Operations Lead: Lauren ("we both approve"), 2026-12-12.

## 11. Supabase Realtime design

- Publish only approved tables and minimal columns/events.
- Subscribe through authenticated channels subject to RLS.
- Use events as invalidation signals; fetch authoritative state after receiving them.
- On reconnect or browser visibility restore, refetch queue/notification state.
- Use deterministic record IDs and timestamps to ignore stale UI updates.
- Do not place confidential document bodies or secrets in broadcast payloads.
- If Realtime fails, polling/manual refresh remains available and workflow writes continue.

## 12. Email architecture

### 12.1 Two delivery paths

| Path | Sender | Use |
|---|---|---|
| Supabase Auth -> Resend SMTP | Auth-specific verified sender/subdomain | Invitation, recovery, email change, security notices. |
| Application/Edge Function -> Resend API | Operational verified sender/subdomain | WRR/inspection alerts, notifications, documents, reports. |

Auth and operational email use separate sender addresses or subdomains. Production DNS config includes SPF, DKIM, and DMARC. Open/click tracking is disabled unless a business requirement and privacy review justify it.

### 12.2 Durable email lifecycle

Application emails use `email_deliveries` records rather than fire-and-forget calls from transactions.

| Field | Purpose |
|---|---|
| `id` | Internal delivery UUID. |
| `template_key`, `template_version` | Reproducible content identity. |
| `recipient_hash` and protected recipient data | Diagnostics without broad plaintext logging. |
| `resource_type`, `resource_id` | Business source reference. |
| `status` | `queued`, `sending`, `sent`, `delivered`, `bounced`, `complained`, `suppressed`, `failed`. |
| `provider_email_id`, `message_id` | Provider correlation. |
| `idempotency_key` | Prevent duplicate send. |
| `attempt_count`, `next_attempt_at`, `last_error_code` | Retry control. |
| timestamps/correlation | Operations and audit. |

Sensitive body content is rendered at send time from approved data or stored only when retention requirements demand it.

### 12.3 Send behavior

- Commit the business transaction and queued delivery atomically where possible.
- Worker claims the delivery/job and sends with a stable Resend idempotency key.
- Transient failures retry with backoff.
- Permanent suppression/bounce becomes operator-visible and does not loop indefinitely.
- Email failure never reverses already committed inventory movement.

### 12.4 Webhook behavior

`/api/webhooks/resend`:

1. Reads the raw request body.
2. Verifies the provider signature before JSON processing.
3. Checks/stores the unique webhook delivery ID.
4. Returns success for already processed events.
5. Applies state updates idempotently using provider timestamp because delivery order is not guaranteed.
6. Records sanitized unknown/event failures for investigation.

`webhook_receipts` retains provider, event ID, event type, received/processed timestamps, status, correlation, and redacted error. Raw payload retention is minimized and policy-driven.

## 13. Rate-limiting design

### 13.1 Limiter classes

| Class | Examples | Algorithm | Dependency failure |
|---|---|---|---|
| Auth abuse | sign-in adjunct, recovery, invite | Sliding window by HMAC(email)+IP | Fail closed or safe generic unavailable response. |
| Privileged mutation | RBAC changes, overrides | Sliding/token bucket by user+IP | Fail closed. |
| Public webhook | provider endpoint | Signature first/appropriate IP-global guard | Do not reject valid retries solely due to a shared coarse limit; use dedupe. |
| Warehouse operation | scans, receiving confirmation | Auth user/device + operation-specific token bucket | Prefer idempotency and bounded burst; dependency failure policy documented per action. |
| Expensive feature | chatbot/report export | Strict per-user token/sliding window | Fail closed with retry guidance. |
| Low-risk read | selected search/read APIs | Broad per-user/IP guard | May fail open with Sentry warning. |

Exact limits remain configuration, not hard-coded business rules. Tests use deterministic clock/limiter adapters.

### 13.2 Identifier privacy

Normalize account identifiers, then HMAC with `RATE_LIMIT_IDENTIFIER_SECRET`. Redis keys include environment and limiter namespace. Raw emails, party names, tokens, and document IDs are excluded unless a non-sensitive opaque ID is appropriate.

### 13.3 Upstash timeout

The rate-limit wrapper interprets timeout/dependency failure explicitly instead of accepting the library's generic behavior for every endpoint. It emits a redacted Sentry metric/event and follows the limiter class's fail-open/fail-closed policy.

## 14. Background jobs and outbox design

### 14.1 Operational tables

#### `service_jobs`

| Field | Purpose |
|---|---|
| `id` | Job UUID. |
| `job_type`, `payload_version`, `payload` | Versioned validated handler input. |
| `resource_type`, `resource_id` | Optional source reference. |
| `status` | `queued`, `leased`, `succeeded`, `retry_wait`, `failed`, `cancelled`. |
| `idempotency_key` | Unique business-effect key. |
| `priority` | Small bounded priority scale. |
| `available_at` | Earliest claim time. |
| `lease_owner`, `lease_expires_at` | Crash-safe claim. |
| `attempt_count`, `max_attempts` | Retry budget. |
| `last_error_code`, `last_error_summary` | Redacted diagnostics. |
| `actor_user_id`, `executor`, `correlation_id` | Attribution. |
| `created_at`, `started_at`, `completed_at`, `updated_at` | Lifecycle. |

#### `webhook_receipts`

Durably deduplicates external provider events and records processing outcome.

#### `email_deliveries`

Tracks email-specific lifecycle and provider correlation; it may link to a `service_jobs` send job.

These tables are infrastructure operational state, not replacements for feature audit or domain ledgers.

### 14.2 Enqueue pattern

Feature code inserts a domain mutation and corresponding `service_jobs`/delivery record in one PostgreSQL transaction. The job payload contains identifiers, not a stale copy of all business data. At execution, the handler refetches authoritative state and revalidates whether the effect is still appropriate.

**Idempotency key format:** `{job_type}:{resource_type}:{resource_id}:{business_event_id}`, where `business_event_id` is the UUID of the originating committed record (e.g., the `wrr_documents.id` for a WRR PDF generation job) rather than a random UUID, so the key is stable across retries and replays. Keys are at most 255 characters. Jobs that are not tied to a single source record use `{job_type}:{scope_key}:{utc_date}:{run_uuid}` where `run_uuid` is generated once at enqueue time. Duplicate enqueue of a key that already exists in a non-failed state returns the existing job silently rather than creating a duplicate.

**Enqueue contract:** a job is only considered enqueued when both the domain mutation row and the `service_jobs` row are committed in the same transaction. A job row without a committed source record must not be processed; the handler validates source-record existence at claim time.

### 14.3 Claim pattern

The worker claims a bounded batch using a transaction and row locking (`FOR UPDATE SKIP LOCKED` or an equivalent reviewed function), sets a lease, commits, and processes outside the claim transaction. Completion updates only when the lease owner matches. Expired leases return to retry through a recovery sweep.

### 14.4 Retry and failure

- Exponential backoff with jitter. Backoff formula: `next_delay = min(base × 2^(attempt−1) + jitter, max_delay)` where `base = 30 seconds`, `max_delay = 3600 seconds`, and `jitter` is a uniform random value in `[0, 30)` seconds. Total time to dead-letter under the default 8-attempt budget is approximately 2–3 hours.
- Default `max_attempts`: 8 for external-service jobs (email, PDF generation, Storage operations); 5 for internal database-only operations. Override per job type in the handler registry.
- Error taxonomy: transient dependency (network, provider 5xx, timeout), rate limit (provider 429), invalid payload (non-retryable), authorization/state conflict (non-retryable), permanent provider rejection (non-retryable), unknown (retried once, then dead-lettered).
- Retry only transient and rate-limit classes.
- Dead-letter after `max_attempts` or a non-retryable error class.
- Authorized operator may replay only after reviewing current state; replay retains original and new correlation IDs.

### 14.5 Scheduling

- `pg_cron` schedules UTC worker invocations and maintenance sweeps.
- `pg_net` invokes Edge Functions over HTTPS where needed.
- Project URL and invocation token live in Supabase Vault.
- Schedule definitions are migrations/configuration, not dashboard-only knowledge.
- Business schedules document their Asia/Manila interpretation and daylight-saving assumptions (the Philippines does not currently use DST, but UTC storage remains canonical).
- Keep concurrency and duration below Supabase Cron/Edge Function limits; split work into batches.

### 14.6 When to reconsider BullMQ

Create a new approved infrastructure revision if any workload requires:

- a persistent worker with processing beyond Edge Function limits;
- sustained high queue throughput/concurrency;
- complex dependency graphs, pause/resume, or queue-level priorities not met safely;
- low-latency job dispatch that polling/cron cannot meet;
- workloads unsuitable for database-backed queue contention.

That revision must add a worker hosting service, deployment, scaling, monitoring, Redis durability, and recovery design—not only the BullMQ package.

## 15. Observability design

### 15.1 Sentry initialization

- Client config for browser errors with aggressive PII scrubbing.
- Server config for Server Components, Actions, Route Handlers, and Node integrations.
- Edge config only for actual Edge/Middleware code.
- Next.js instrumentation registers server/edge monitoring at startup.
- Build integration creates a release from source revision and uploads source maps using a build-only token.

### 15.2 Event policy

Attach:

- environment and release;
- route/operation/job type;
- correlation ID;
- safe user UUID or irreversible surrogate only when approved;
- party/flow identifiers only when necessary and non-sensitive;
- dependency/error category.

Strip:

- cookies, JWTs, authorization headers, database URLs, API keys;
- passwords, recovery/invitation links;
- uploaded file bodies and document contents;
- unbounded request/response payloads;
- unnecessary names, emails, phone numbers, addresses, tax IDs, and pricing details.

Session Replay is off by default. Tracing sample rates are environment-specific and cost-capped. Expected authorization denials and validation failures are measured without flooding error alerts.

### 15.3 Correlation

The canonical request-level correlation ID header is `X-Correlation-Id`. Inbound values from approved internal callers (e.g., Supabase Cron invoking an Edge Function) are accepted after format validation (UUID v4, ≤ 64 characters). All other requests — including all browser-originated requests — receive a server-generated UUID v4 regardless of any client-supplied value. The header name is normalized to lowercase internally; the outbound response repeats it as `x-correlation-id` for diagnostic use.

The correlation ID is propagated to: database audit and security event rows, `service_jobs.correlation_id`, `email_deliveries.correlation_id`, Resend API request metadata/tag fields, `webhook_receipts.correlation_id`, Sentry event/span context, and Edge Function invocation headers. Never trust an arbitrary long client value as a log field; log only the server-generated or validated value.

### 15.3.1 Offline sync boundary

`03-offline-mode-and-client-storage` uses the same server boundary as online workflows. `/api/sync` resolves the current Supabase Auth session, accepts only the approved Tier 1 observation types, and delegates each accepted observation to the owning domain command with current capability, scope, business-state, idempotency, and RLS checks. The endpoint propagates the validated correlation ID and redacted monitoring context; it never accepts cached permissions, client-supplied actor authority, or a client-created infrastructure job as proof of authorization.

Foreground/reconnect synchronization is the v1 contract. A service worker may wake the client and request synchronization, but it is not an independent executor and cannot bypass the authenticated server path. User-scoped reads and writes use the Supabase session client/Data API by default; any Drizzle user-identity wrapper remains gated on the real-Postgres isolation verification in §23 item 9.

### 15.4 Alert matrix

| Signal | Severity | Owner/action |
|---|---|---|
| Sign-in or protected shell unavailable | Critical | On-call investigates Auth/Vercel/Supabase. |
| Inventory mutation error spike | Critical | Stop/promote rollback; verify ledger integrity. |
| Migration failure | Critical | Block release; no retry without diagnosis. |
| Database capacity/connection exhaustion | Critical | Protect writes, inspect pool/queries/plan. |
| Job dead letters or backlog age breach | High | Review dependency and safe replay. |
| Email bounce/failure spike | High | Check Resend/domain/suppression; operations notified. |
| Upstash unavailable | High/Medium | Verify fail policy and abuse exposure. |
| Realtime unavailable | Medium | Confirm fallback/refetch; workflows continue. |
| Storage upload/download failures | High | Protect evidence/document workflow and investigate. |

## 16. Health and readiness

`/api/health` returns a minimal status, build revision, and timestamp without secrets, provider URLs, query details, or user data.

- Liveness: application process can serve a basic response.
- Readiness: optional shallow checks for critical configuration/database; protected or provider-internal detail remains in telemetry.
- Deep checks run from controlled monitoring/operations, not an unauthenticated public endpoint.
- Health checks never perform inventory mutations or send email.

## 17. CI/CD design

### 17.1 Pull-request pipeline

```mermaid
flowchart LR
    A[Pull request] --> B[Install from lockfile]
    B --> C[Lint + typecheck + unit tests]
    C --> D[Start/reset isolated Supabase/Postgres]
    D --> E[Apply all migrations + integration tests]
    E --> F[Production Next.js build]
    F --> G[Playwright selected suites]
    G --> H[Vercel protected preview]
```

No PR pipeline receives production secrets. Migration tests include RLS and SQL functions against real Postgres as required by `testing.md`.

### 17.2 Staging release

1. Serialize staging migration.
2. Apply migrations through Supabase CLI/approved pipeline.
3. Deploy Edge Functions/configuration.
4. Deploy/promote Next.js staging build.
5. Run integration, E2E, webhook, email, Storage, job, and smoke checks.
6. Observe for the defined soak period when the change is operationally risky.

### 17.3 Production release

1. Verify approved spec/tasks and sign-offs for included features.
2. Confirm backup/recovery readiness for risky migrations.
3. Acquire deployment/migration lock.
4. Apply backward-compatible migration phase.
5. Deploy Edge Functions and application in documented compatible order.
6. Run non-destructive production smoke tests.
7. Verify Sentry release, cron jobs, job backlog, Auth, and database health.
8. Record release owner, revision, migrations, and outcome.

### 17.4 Rollback

- Application: promote previous known-good Vercel deployment when schema remains compatible.
- Edge Function: redeploy previous compatible function revision.
- Database: prefer forward-fix. Restore/PITR only when impact analysis justifies replacing current database state.
- Migration rollback scripts are manually reviewed and never assumed safe for destructive changes.
- If a migration and app release cannot be independently rolled back, the release is not production-ready.

## 18. Backup and disaster recovery

### 18.1 Database

- Enable daily managed backups at minimum.
- Enable PITR for production to meet the target RPO.
- Monitor backup/PITR status.
- Take an approved logical backup before high-risk migrations when useful.
- Test restore into an isolated project on a recurring schedule and before launch.
- In addition to the daily/PITR operational backup above, take one long-term
  yearly archival backup (a full logical snapshot, retained separately from
  the rolling daily/PITR window) for retention and compliance purposes. The
  archival cadence is additive, not a substitute — it does not change the
  15-minute/24-hour operational RPO target in `requirements.md`. Archival
  snapshots follow the same restore-test discipline as operational backups
  (recurring test restore into an isolated project) and the same secondary-
  destination handling as Storage exports (Section 18.2).

### 18.2 Storage

Database backup does not protect object bytes. A scheduled export copies object contents plus a manifest containing bucket, path, size, hash, source resource, and timestamp to an approved secondary destination. Restore verifies hashes and re-establishes database linkage without making private objects public.

### 18.3 Configuration recovery

Maintain a controlled recovery inventory for:

- Vercel project/domain/environment settings;
- Supabase project configuration, migrations, Auth templates/redirects, Storage buckets/policies, Realtime publications, Edge Functions, Cron, and Vault secret names;
- Resend domains, DNS records, senders, API keys, and webhooks;
- Upstash databases/tokens/limiter namespaces;
- Sentry projects, DSNs, alerts, releases, and sampling;
- DNS provider records and ownership.

Secret values remain in approved secret stores, not recovery documents. Recovery documents explain how authorized owners regenerate/rotate them.

### 18.4 Restore validation

After isolated restore:

1. Apply/verify migration history.
2. Validate row counts/checksums for critical tables.
3. Verify immutable inventory ledger constraints.
4. Verify RLS with representative roles/parties.
5. Reconcile Storage manifests and object hashes.
6. Verify Auth configuration without emailing real users.
7. Disable or redirect external jobs/email/webhooks in the restore environment.
8. Run application smoke and selected E2E tests.

## 19. Security operations

### 19.1 Provider access

- Individual provider accounts only.
- MFA for production administrators where supported.
- Least-privilege project/team roles.
- Quarterly access review and immediate offboarding.
- Separate CI service identities/tokens from human credentials.
- Provider audit logs/change records retained according to policy.

### 19.2 Secret lifecycle

| Secret class | Storage | Rotation trigger |
|---|---|---|
| Vercel runtime secrets | Vercel environment settings | Exposure, personnel/access change, scheduled review. |
| Supabase runtime/admin keys | Vercel/Supabase secrets | Exposure or project key rotation. |
| Database credentials | Vercel/CI secret store | Exposure, operator change, scheduled rotation. |
| Edge Function secrets | Supabase secrets/Vault | Exposure, handler/service change. |
| Provider API/webhook keys | Vercel/Supabase/CI as scoped | Exposure, endpoint change, scheduled rotation. |
| Sentry auth token | CI only | Exposure or build identity change. |

Rotation runbooks include overlap where supported, deployment, verification, and revocation of old credentials.

### 19.3 Webhook security

- HTTPS only.
- Verify current provider signature over raw body.
- Enforce body-size/content-type limits.
- Deduplicate at-least-once delivery.
- Process out of order safely.
- Return quickly after durable receipt where processing could exceed timeout.
- Never authorize a business action solely because a payload contains a known resource ID.

## 20. Cost and capacity controls

Maintain a service register with owner, plan, region, monthly budget, hard/soft limits, alert thresholds, renewal, and escalation.

Primary capacity indicators:

- Vercel function invocations, duration, memory, build minutes, bandwidth.
- Supabase compute, database size, connections, query latency, egress, Realtime usage, Storage, Edge invocations, Cron backlog.
- Resend sends, bounces, complaints, suppression, webhook failures.
- Upstash commands, storage, latency, rate-limit analytics cardinality.
- Sentry errors, spans, attachments, source maps, and quota discard rate.

Core inventory writes receive budget/capacity priority over Realtime decoration, verbose tracing, report exports, and chatbot traffic.

## 21. Incident runbooks

Every runbook includes symptoms, severity, first checks, safe mitigations, data-integrity checks, escalation, communications, recovery, and evidence to preserve.

Required runbooks:

- Vercel deployment/runtime outage.
- Supabase database outage or connection exhaustion.
- Failed/blocked migration.
- Auth invitation/sign-in/recovery outage.
- RLS or service-role exposure incident.
- Storage upload/download or object-loss incident.
- Realtime degradation.
- Resend delivery/domain/webhook incident.
- Upstash outage or rate-limit misconfiguration.
- Edge Function/Cron failure and job backlog/dead letters.
- Sentry outage/quota exhaustion.
- Secret leak/rotation.
- Database or Storage restore.

Warehouse-facing runbooks explicitly state whether operations pause, switch to approved offline Tier 1 behavior, or use a controlled manual continuity process.

## 22. PDF generation and document artifact design

### 22.1 Ownership and rendering layer

PDF generation is owned by `04` infrastructure and executes in a trusted server-side Node.js process only. Browser and Edge runtimes do not render PDFs. The shared rendering infrastructure lives at `/lib/documents/` with document templates at `/lib/documents/templates/` (the implementation target path per the steering document template contract, Section 1.3 of `task-revision-implementation-plan.md`).

Feature spec ownership of template content:

- `07` owns WRR content, field contract, and receiving print/reprint behavior.
- `10` owns pick-list and acknowledgement-receipt content, pricing snapshots, artifact versioning, preview, print, and reprint.
- `04` owns the renderer, Storage upload path, artifact status tracking, retry, integrity verification, and failure recovery.

### 22.2 Render-to-storage sequence

1. A domain event or authorized user action enqueues a `generate_pdf` job (job type `document.generate`) with the document type, source record UUID, and requested artifact version.
2. The job handler claims the job atomically (Section 14.3) and fetches current authorized source-record state.
3. The appropriate template under `/lib/documents/templates/` renders with the fetched state into a PDF buffer in the Node.js process.
4. The buffer is uploaded to the designated private Storage bucket and path (Section 10.1, 10.2).
5. The handler computes a SHA-256 hash of the buffer and, in a single database transaction: records bucket, object path, MIME type (`application/pdf`), byte size, and hash on the source document record or a linked artifact record; sets `artifact_status = 'generated'`; marks the job succeeded.
6. If the Storage upload or database update fails, the job retries per Section 14.4. The source document retains `artifact_status = 'pending'` or `'generating'` until the transaction commits successfully.

### 22.3 Artifact status lifecycle

| Status | Meaning |
|---|---|
| `pending` | Generation not yet started or job not yet claimed. |
| `generating` | Job leased; render and upload in progress. |
| `generated` | PDF stored and source record updated; hash recorded. |
| `failed` | Max retries exhausted; dead-lettered; operator review required. |
| `superseded` | A newer version exists; retained for audit per retention policy. |

### 22.4 Failure path

When a `document.generate` job reaches dead-letter (`artifact_status = 'failed'`):

- The source document record remains valid; only the artifact file is absent.
- The operator-visible dead-letter queue (Section 14.4) surfaces the failure within the standard job-monitoring alert threshold (Section 15.4).
- An authorized operator triggers a safe replay after reviewing current source-record state. Replay creates a new job that retains both the original and the replay correlation IDs in its `correlation_id` field (comma-separated UUIDs, ≤ 512 characters).
- Replay is only permitted when the source document's status is consistent with regeneration (e.g., not cancelled or superseded).

### 22.5 Artifact reconciliation with source documents

A generated artifact is linked to its source document by the source record UUID (stored in `service_jobs.resource_id`) and by the object path in Storage (stored on the artifact or source record). Reconciliation is correct when all three hold:

1. The SHA-256 hash recomputed from the retrieved Storage object matches the stored hash.
2. The `artifact_status` on the source document matches the Storage object's existence.
3. No orphaned Storage objects exist without a corresponding source document reference.

A scheduled reconciliation sweep runs daily in UTC off-peak hours. It queries source records whose `artifact_status` is `pending` or `generating` beyond `max_job_duration + lease_expiry_buffer` and re-enqueues generation when no live (leased or queued) job exists. The Storage inventory/export process (Section 10.4) verifies reconciliation before writing manifests.

## 23. Provider failure policies

Each external provider has an explicit policy. "Fail closed" means the operation returns an error and does not proceed. "Fail open" means the operation continues without the provider's contribution, the failure is logged and alerted, and the degraded experience is acceptable for that use case.

| Provider | Failure scenario | Policy | Rationale |
|---|---|---|---|
| Resend — application email | API timeout or temporary unavailability | Fail open — retry asynchronously via `email_deliveries` job; committed inventory transactions are not reversed. | Email is non-critical to warehouse-state consistency; durable retry recovers delivery. |
| Resend — Auth SMTP | Supabase Auth email delivery failure | Fail closed — invitation/recovery flow returns a safe error; no fallback SMTP is used. | Delivering Auth links through an unverified relay is a security risk. |
| Upstash Redis — rate limiting | REST timeout or connection error | Per limiter class (Section 13.1): Auth-adjacent and privileged-mutation limiters fail closed; low-risk reads may fail open with a Sentry warning event. | Auth-abuse protection must not silently drop; low-risk reads tolerate a brief unguarded window. |
| Sentry | Event ingestion failure or quota exhaustion | Fail open — the application continues; no business operation is blocked on Sentry availability. Quota exhaustion triggers an operator alert via the provider dashboard. | Monitoring must not create a circular dependency on application uptime. |
| Supabase Realtime | Degradation or unavailability | Fail open — write workflows complete through Server Actions/Route Handlers; the UI falls back to polling or manual refresh (Section 11). | Realtime is a decoration/invalidation signal and is not in the write path (FR-10). |
| Supabase Storage — upload | Upload failure during document generation or evidence capture | Fail closed — the job is retried; the source record is not marked complete until Storage confirms the object and the hash is recorded. | An unlinked or unverified artifact is a data integrity gap; retry recovers it. |
| Supabase Storage — download / signed URL | Object not found or temporary unavailability | Fail closed for required operational documents (WRR, pick list, acknowledgement receipt); fail open with a user-visible error for optional document previews so the parent workflow is not blocked. | Required documents must be accessible or the failure must surface; optional previews are non-blocking decorations. |
| Supabase Vault / Edge Function secrets | Secret resolution failure at job startup | Fail closed — the job handler exits without processing; the job enters retry then dead-letter per its error class. | Executing a job without its required credentials may produce incorrect or dangerous side-effects. |
| Supabase backup / PITR | Missed backup window or backup-status failure | Not a runtime dependency — the application does not degrade; monitoring alerts the operator via the provider dashboard and Sentry alert. | Backup failure does not justify degrading live warehouse operations, but must be surfaced immediately for recovery planning. |

## 24. Requirement traceability

| Requirement | Design sections |
|---|---|
| FR-1 Environment isolation | 5 |
| FR-2 Environment configuration | 6 |
| FR-3 Next.js/Vercel runtime | 7 |
| FR-4 Domains/transport/headers | 7.3-7.4, 19 |
| FR-5 PostgreSQL connections | 8.1-8.4 |
| FR-6 Drizzle/RLS | 8, 8.6 |
| FR-7 Database integrity/performance | 8.5, 15, 17-18 |
| FR-8 Supabase Auth | 9 |
| FR-9 Supabase Storage | 10, 18.2, 22 |
| FR-10 Supabase Realtime | 11, 23 |
| FR-11 Resend/Auth SMTP | 12, 23 |
| FR-12 Upstash | 13, 23 |
| FR-13 Background jobs | 14, 22 |
| FR-14 Sentry/provider telemetry | 15, 23 |
| FR-15 Health/correlation | 15.3, 16 |
| FR-16 CI/CD | 17 |
| FR-17 Backup/recovery | 18, 23 |
| FR-18 Secrets/access | 19, 23 |
| FR-19 Cost/capacity | 20 |
| FR-20 Incident/change management | 17, 21 |
| Template contract (§1.3 steering) | 8.6, 10.1, 10.2, 22 |
| Provider failure policies | 23 |

## 23. Decisions and validation still required

1. Provider plans, final measured region identity, and account owners.
2. PITR, Supabase Branching, Vercel custom environments, and deployment-protection plan capabilities.
3. Operational verification of the approved RPO/RTO/SLO and support-hours targets.
4. Storage secondary-backup destination and malware/restricted-upload strategy.
5. Operationalize the approved 24-hour Auth session/refresh/revocation policy, optional v1 MFA, and narrow redirect allowlist.
6. Exact rate limits after realistic load/abuse testing.
7. Sentry sampling, retention, alert destinations, and privacy approval.
8. Audit/business/provider log retention periods.
9. Real-Postgres validation of any user-scoped Drizzle transaction wrapper; until validated, the Supabase session client/Data API remains mandatory for user RLS paths.
10. Final job schedules and Edge Function batch/concurrency settings after workload specs `07` through `19` are drafted.

## 24. Official implementation references

Verified 2026-08-04:

- [Supabase: connect to PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Supabase: connection management](https://supabase.com/docs/guides/database/connection-management)
- [Supabase: deployment and branching](https://supabase.com/docs/guides/deployment)
- [Supabase: migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase: backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase: production checklist](https://supabase.com/docs/guides/deployment/going-into-prod)
- [Supabase: Auth custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase: scheduled Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)
- [Supabase: Cron](https://supabase.com/docs/guides/cron)
- [Vercel: environments](https://vercel.com/docs/deployments/environments)
- [Vercel: environment variables](https://vercel.com/docs/environment-variables)
- [Vercel: deployment protection](https://vercel.com/docs/deployment-protection)
- [Next.js 15: instrumentation](https://nextjs.org/docs/15/app/api-reference/file-conventions/instrumentation)
- [Upstash: Rate Limit](https://upstash.com/docs/redis/sdks/ratelimit-ts/overview)
- [Upstash: rate-limit algorithms](https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms)
- [Resend: domains](https://resend.com/docs/dashboard/domains/introduction)
- [Resend: webhooks](https://resend.com/docs/webhooks/introduction)
- [Sentry: Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/)
