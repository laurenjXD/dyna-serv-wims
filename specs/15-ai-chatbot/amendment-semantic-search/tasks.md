# Spec 15 Amendment Proposal — Semantic Search Tasks

Status: Approved
Updated: 2026-12-18

## Sign-off status

- Product/Operations: approved knowledge-only semantic search, lexical
  fallback, and no embeddings for protected live records on 2026-12-18.
- Provider choice: proposed OpenAI `text-embedding-3-small`; account ZDR
  approval and endpoint data residency are unverified.
- Spec 04 privacy/provider owner: User, authorized owner sign-off, 2026-12-18.
- Spec 01/02 database and access review: User, authorized owner sign-off, 2026-12-18.
- Technical Lead: User, authorized technical sign-off, 2026-12-18.

## Tasks

- [x] Record the approved semantic-search scope and exclusion of live records.
- [x] Preserve lexical search as the no-provider fallback.
- [ ] Before activation, confirm OpenAI API project ZDR approval for
  `/v1/embeddings` and record the exact account configuration.
- [ ] Before activation, confirm acceptable processing region and record it
  for each environment in Spec 04.
- [x] Approve vector-table ownership, access labels, deletion/versioning, and
  RLS/query design through Specs 01, 02, 04, and 15.
- [x] Implement the controlled indexing job, `pgvector` search, lexical/vector
  rank merge, and lexical-only fallback. Keep embeddings disabled until the
  external pre-activation checks and disclosure update are complete.
- [x] Add unit coverage for provider gates, denial, ranking, and fallback.
- [ ] Run real-Postgres, provider integration, and Playwright coverage.
- [x] Record user-approved requirements, design, task, owner, and technical
  sign-offs, 2026-12-18.
