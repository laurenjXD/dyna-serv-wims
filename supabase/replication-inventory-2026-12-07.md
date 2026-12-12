# WIMS Supabase Replication Inventory — 2026-12-07

## Scope

The app URL, legacy API key project refs, and Postgres connection string now resolve to the same Supabase project. This inventory uses read-only PostgreSQL catalog queries through that matched local connection, plus repository files. It does not contain database records, file contents, credentials, or secret values. No live database settings were changed.

The schema snapshot named in earlier drafts (`schema-export-2026-12-07.sql`) is **not in the repository**. It must be regenerated from the source project before it can be reviewed or used. Counts below were re-checked against the live project on 2026-12-10 where marked.

## Database

| Item | Source status |
|---|---|
| Public tables | 121 (live 2026-12-10); RLS enabled on all 121, forced on 14 (live 2026-12-10) |
| Views | 7 views and 1 materialized view |
| Functions (public schema) | 314 (live 2026-12-10) |
| Non-internal triggers | 22 |
| Indexes | 438 (live 2026-12-10) |
| Public RLS policies | 120 (live 2026-12-10) |
| Installed extensions | `pg_stat_statements` 1.11, `pgcrypto` 1.3, `plpgsql` 1.0, `supabase_vault` 0.3.1 |
| Realtime | One publication exists; zero tables are currently published |
| Cron scheduling | `cron.job` is absent; `pg_cron` and `pg_net` are not installed |

### Migration history needs reconciliation

The repository contains 86 SQL migration files. Four files (`003201_`, `003301_`, `003401_`, `003501_`) have malformed numeric prefixes that collide with `0032`–`0035`; see the system audit. The live database has one row in `supabase_migrations.schema_migrations`, but it does not have a normal numeric migration version. The Drizzle migration history table has one row as well. Local migrations `0032` and `0036` define cron-related work, while the live database has no cron schema or job table.

This means the local migration files cannot yet be treated as a verified record of what was applied to the live database. Compare the live schema with the repository migration history before replaying migrations or applying them to a company project. Do not run `db push` based on this inventory alone.

## Storage

The source project has 7 private buckets, 0 policies on `storage.objects` (live 2026-12-10; the earlier draft counted 16), and zero stored objects.

| Bucket | Public | Max file size | Allowed types | Objects |
|---|---:|---:|---|---:|
| `cipl-documents` | No | 10 MiB | PDF, PNG, JPEG | 0 |
| `delivery-receipts` | No | 10 MiB | PDF, PNG, JPEG | 0 |
| `dra-documents` | No | 10 MiB | PDF, XLSX, XLS, CSV | 0 |
| `generated-documents` | No | 20 MiB | PDF | 0 |
| `inspection-evidence` | No | 10 MiB | PNG, JPEG, WebP | 0 |
| `migration-source-files` | No | 50 MiB | XLSX, XLS, CSV | 0 |
| `profile-avatars` | No | 2 MiB | JPEG, PNG, WebP | 0 |

The schema export does not carry bucket settings or Storage files. Bucket settings and Storage policies must be recreated separately. The current zero-object count means no existing Storage objects were identified to copy at inventory time.

## Authentication

The public Auth settings endpoint confirmed:

- Email sign-in is enabled; phone sign-in and anonymous sign-in are disabled.
- Sign-ups are allowed.
- Email auto-confirm is disabled, so the destination should require email confirmation unless the company chooses a different policy.
- All social providers returned disabled.

These settings do not include the full Auth configuration. In the source project dashboard, still record:

- Enabled providers and sign-up settings
- Email confirmation, password, and session requirements
- Email templates and redirect allow-list / Site URL
- SMTP provider, sender details, and credential source
- Password minimum / strength requirements, session settings, and any enabled MFA or auth hooks

The public settings endpoint did not return the Site URL, redirect allow-list, password rules, templates, SMTP configuration, or Auth hook settings. Those source values remain pending Dashboard access; they have not been guessed or replaced with defaults.

Create the first company administrator through the WIMS invitation/provisioning flow. Do not copy developer test accounts by default. Keep SMTP credentials in the company’s secret manager and enter them directly in the company project.

## Backend services

| Item | Source status |
|---|---|
| Edge Function source | `supabase/functions/vmi-daily-balance-trigger/index.ts` exists in the repository; hosted deployment status is unknown |
| Required Edge Function secrets | `VMI_DAILY_BALANCE_SHARED_SECRET`, `VMI_APP_BASE_URL` (values are not recorded here) |
| Scheduled jobs | None found in the live `cron.job` table; local migrations describe expected pg_cron scheduling |
| Database webhooks | No `supabase_functions.hooks` table was found; dashboard-level integrations remain unverified |
| External integrations | Repo template names Resend, Upstash, and Sentry. Their local values are unset; production values/status are unknown |

Deploy the function and recreate its secrets only after the company Supabase project and company Vercel URL are ready. Confirm the cron schedule separately; the current source database does not show an active cron job.

## Still required from the company project owner

- Provide access to the destination Supabase project and confirm whether the destination is a fresh database or must receive operational records and user accounts.
- Provide the company Vercel project/team and the chosen production subdomain.
- Recreate Authentication, Storage, Edge Function secrets, Realtime, schedules, and external service settings in the destination.
- Test sign-in, authorization, file access, background jobs, and application workflows before production use.

Do not put passwords, access tokens, service-role keys, SMTP credentials, or other secret values in this file or in chat.

## Checklist status — all 29 items

This is a source-side inventory. “Captured” means the current source value is recorded here or in the schema snapshot; it does not mean the setting has been applied to a company project.

### Database — 9 items

| Item | Status |
|---|---|
| Tables and columns | Not in repo: schema snapshot missing; regenerate before use |
| Primary and foreign keys | Not in repo: schema snapshot missing; regenerate before use |
| Constraints and indexes | Not in repo: schema snapshot missing; regenerate before use |
| Database views | Not in repo: schema snapshot missing; regenerate before use |
| SQL functions and RPCs | Not in repo: schema snapshot missing; regenerate before use |
| Triggers | Not in repo: schema snapshot missing; regenerate before use |
| Database extensions | Names and versions captured above; install on target only after migration review |
| Row-level security policies | 120 public policies (live 2026-12-10); 0 Storage policies found on `storage.objects` |
| Table and function permissions | Not verifiable from the repo: the schema snapshot is missing. Regenerate, then verify target defaults before applying |

### Authentication — 8 items

| Item | Status |
|---|---|
| Enabled authentication providers | Email on; phone, anonymous, and social providers off |
| User registration settings | Sign-ups allowed |
| Email confirmation settings | Email auto-confirm off |
| Password requirements | Dashboard review required |
| Email templates | Dashboard review required |
| SMTP configuration | Dashboard review required; credentials must come from the mail provider/secure vault |
| Application roles and permissions | Source schema has 4 roles, 63 permissions, 0 role-permission mappings; role data is not in the schema snapshot and needs review before seeding |
| Initial company administrator | Create through the company project’s invite/provisioning flow; no account was copied |

### Storage — 6 items

| Item | Status |
|---|---|
| Storage buckets | All 7 source buckets are listed above |
| Public or private bucket settings | All 7 are private |
| Storage access policies | 0 policies on `storage.objects` (live 2026-12-10; the earlier draft counted 16) |
| File size restrictions | Captured in the bucket table above |
| Allowed file types | Captured in the bucket table above |
| Required existing files | Source query found 0 objects |

### Backend services — 6 items

| Item | Status |
|---|---|
| Edge Functions | One source function is in the repo; hosted deployment status needs Dashboard/Management API access |
| Edge Function secrets | Required names recorded above; values must be set from the secure source, not copied into this report |
| Realtime configuration | One publication exists, with 0 published tables |
| Scheduled jobs | No active cron schema/jobs; local migrations describe expected scheduling and need reconciliation |
| Database webhooks | No `supabase_functions.hooks` table found; verify any dashboard-level hooks |
| External integrations | Resend, Upstash, and Sentry are named in the repo template; local values are unset, production settings are unknown |

## Remaining access needed to finish replication

- A working read-only view of the source Supabase Dashboard (Auth templates/SMTP, function deployment, and platform settings).
- A company Supabase destination project and permission to configure it.
- A company Vercel project/team and chosen production domain before connecting app URL, Auth redirects, and Edge Function targets.
- Reconciliation of the live migration history before applying schema, Storage policy, RBAC, or cron changes.
