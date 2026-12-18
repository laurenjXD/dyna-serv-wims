# Spec 15 Amendment Proposal — Semantic Search for Approved Knowledge

Status: Draft — embedding provider and privacy controls pending
Updated: 2026-12-18

## 1. Purpose and scope

Add semantic retrieval alongside the existing lexical/domain-synonym ranking
for the approved, versioned assistant help corpus. Current protected records
remain available only through permission-checked typed adapters; no live
business record, import row, document artifact, prompt, or transcript may be
added to a vector index.

The user approved this search scope on 2026-12-18. OpenAI `text-embedding-3-small`
is the proposed embedding model, subject to confirmation that the WIMS account
can enforce approved Zero Data Retention and acceptable data residency for the
Embeddings endpoint. No embedding request may be enabled until that provider
gate is verified.

## 2. Requirements

1. Retrieval SHALL use lexical and semantic ranking over approved help text;
   lexical retrieval remains available when embeddings are unavailable.
2. The vector corpus SHALL contain only curated help and workflow guidance
   with stable document IDs, versions, and permission labels.
3. Authorization labels SHALL be applied before candidate retrieval. The
   current grants and scopes SHALL be checked on every question.
4. Live business facts SHALL be fetched only through the existing named,
   bounded, user-bound RLS adapters. They SHALL NOT be embedded or copied to
   the vector corpus.
5. The user's query text and curated help text sent for embedding SHALL use a
   separately approved provider, model, retention, and data-residency policy.
6. Query embeddings SHALL be ephemeral and SHALL NOT be persisted. Stored
   vectors SHALL be deleted or regenerated when the source document version,
   access labels, or embedding model changes.
7. If provider privacy controls are missing, stale, or fail verification, the
   system SHALL use lexical retrieval only and SHALL NOT send an embedding
   request.

## 3. Approval gates

- Confirm OpenAI API project approval for Zero Data Retention on
  `/v1/embeddings`; default abuse-monitoring retention is not accepted for this
  proposal.
- Confirm the permitted processing region for the Embeddings endpoint and the
  account's actual configuration.
- Complete Spec 04 privacy/provider review and Technical/RBAC/database review
  of the vector table and permission-filtered query path.
- Keep this amendment Draft until provider and implementation gates are signed.
