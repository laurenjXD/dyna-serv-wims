# Spec 15 Amendment Proposal — Semantic Search Tasks

Status: Draft — implementation not approved
Updated: 2026-12-18

## Sign-off status

- Product/Operations: approved knowledge-only semantic search, lexical
  fallback, and no embeddings for protected live records on 2026-12-18.
- Provider choice: proposed OpenAI `text-embedding-3-small`; account ZDR
  approval and endpoint data residency are unverified.
- Spec 04 privacy/provider owner: pending.
- Spec 01/02 database and access review: pending.
- Technical Lead: pending model/runtime and indexing review.

## Tasks

- [x] Record the approved semantic-search scope and exclusion of live records.
- [x] Preserve lexical search as the no-provider fallback.
- [ ] Confirm OpenAI API project is approved for ZDR on `/v1/embeddings` and
  verify the exact account configuration.
- [ ] Confirm acceptable processing region for the endpoint and record the
  result in Spec 04 / the provider decision.
- [ ] Approve vector-table ownership, access labels, deletion/versioning, and
  RLS/query design through Specs 01, 02, and 04.
- [ ] Implement the controlled indexing job, `pgvector` search, lexical/vector
  rank merge, and lexical-only fallback after all specs are Approved.
- [ ] Add unit, real-Postgres, provider integration, and Playwright coverage.
- [ ] Mark this amendment Approved only after requirements, design, tasks, and
  source-owner sign-offs are complete.
