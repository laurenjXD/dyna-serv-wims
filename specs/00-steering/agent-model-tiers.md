# Agent Model Tiers

Status: **Plan.** Chooses a capability tier for each build role and for the in-app assistant (`15-ai-chatbot`). Tiers are used instead of model names in repository files. The current model mapping is kept outside the repository.
Date: 2026-12-10

## 1. Tiers

| Tier | Use when | Cost and speed |
|---|---|---|
| **A — most capable** | Correctness-critical reasoning: transactions, idempotency, RLS, migrations, seams between features | Slowest, costliest |
| **B — balanced** | Volume work that still needs judgement: UI, tests, drafting specs, design review | Mid |
| **C — fastest** | Mechanical or well-bounded work: lint and type fixes, documentation from finished code | Fastest, cheapest |

## 2. Build roles

| Role | Tier | Why |
|---|---|---|
| `spec-writer` | B | Drafting and reconciliation are structured writing; a human approves each change |
| `database-builder` | A | Migrations, constraints, and RLS are hard to undo once deployed |
| `db-migration-verifier` | A | Verification must catch what the builder missed |
| `rbac-rls-reviewer` | A | Access-control gaps are security issues |
| `backend-builder` | A | Commit, FIFO/FEFO, idempotency, and reservation logic are correctness-critical |
| `offline-sync-reviewer` | A | Tier 1 and Tier 2 boundary mistakes are silent data errors |
| `integration-reviewer` | A | Seams between receiving, picking, and inspection cause most cross-feature bugs |
| `frontend-builder` | B | Volume of screens; design rules are checked by the auditor |
| `design-system-auditor` | B | Judgement against a written design plan |
| `test-writer` | B | Tests define "done"; they need care but are high volume |
| `build-doctor` | C | Fixes mechanical failures only, per its definition |
| `documentation-writer` | C | Writes from finished, approved code |

## 3. In-app assistant (`15-ai-chatbot`)

- **Runtime tier: B.** The assistant is read-only and grounded in retrieved records, so it needs clear answers and fast responses, not the most capable tier.
- **Re-evaluate** if answer quality on warehouse questions is poor in testing. Move to tier A only after that test, not by default.
- Model calls follow the server-side rules in `15` design (credentials on the server, no blind retries, request IDs).

## 4. Rules

- The model is set per role, not per task. Changing a role's tier is recorded in `revision-log.md`.
- Tier A roles are never used to skip review. Their output still goes through the verifier and reviewer roles named in `CLAUDE.md`.
- No model names in repository files, commit messages, or pull requests.
