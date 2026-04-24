# 00 — Overview

**Status**: Direction chosen; rollout to admin #2 is blocked on repo/schema/auth cleanup.
**Owner**: Joey.
**Scope**: How multiple trusted admins should operate the Progsu CRM safely.

## TL;DR

- The real product today is **a dashboard CRM for structured CRUD + Claude Code with Supabase MCP for unstructured ingest and higher-trust admin ops**.
- We are **not** building an in-app AI copilot right now.
- We are **not** ready to onboard admin #2 yet.
- Before admin #2, we must fix four blockers:
  1. schema authority drift
  2. RLS / auth-model clarity
  3. attribution / audit for both UI and MCP writes
  4. working, tested MCP onboarding artifacts in-repo

## Current product definition

The repo already contains two admin operating surfaces:

1. **Browser dashboard**
   - structured CRUD for contacts, tags, segments, events, and related records
   - Google OAuth login
   - app access gated by `ALLOWED_EMAILS`

2. **Claude Code + Supabase MCP**
   - intended for unstructured-input-to-CRM work
   - bulk repair / backfill / one-off data operations
   - direct SQL against the shared Supabase project

This is the operating model we should plan around. The earlier framing that “the dashboard is read-and-light-edit only” is no longer true for the checked-in repo.

## Architecture

```text
Admin (browser)  ──▶ Next.js dashboard ──▶ Supabase (anon/session client) ──▶ Postgres
                      Google OAuth + ALLOWED_EMAILS gate

Admin (terminal) ─▶ Claude Code ──▶ Supabase MCP ──▶ Postgres
                      PAT-scoped tool path for unstructured/bulk work

Owner-only break-glass
  └── local dev / service-role / migrations / schema repair
```

### Operating split

- **Browser-first**:
  - normal structured CRUD
  - search, browse, filter
  - contact/event/segment/tag edits that fit the UI cleanly

- **Claude/MCP-first**:
  - unstructured ingest from notes, emails, screenshots, dumps
  - bulk normalization/backfill
  - higher-trust cleanup work
  - operations where SQL preview/review is safer than clicking around

## Why this approach still makes sense

At current team size, Claude Code remains the best tool for turning messy inputs into structured CRM records.

But the browser is no longer a passive read shell. The plan must treat this as a **dual-write-path system**, not a terminal-only system with a browse UI on the side.

## Current blockers

These block admin #2 onboarding:

| Blocker | Why it matters | Exit criteria |
|---|---|---|
| Schema authority drift | Repo migrations, typed clients, and `CLAUDE.md` do not describe the same database | Live schema dumped, missing migrations backfilled, types regenerated |
| Auth / RLS ambiguity | Dashboard access, DB access, and MCP access are different control planes today | Docs explicitly define all 3, and repo behavior matches |
| No durable attribution | UI and MCP writes are not consistently attributable | Audit mechanism defined and implemented before admin #2 |
| MCP onboarding not reproducible | `.mcp.json`, docs, README, and env scaffolding are not ready | Clean-machine dry run succeeds without live intervention |

## This plan set, by file

- `00-overview.md` — decision, product definition, blockers, operating model
- `01-access-model.md` — access planes, secrets, revocation, attribution expectations
- `02-onboarding.md` — staged onboarding with prerequisites and verification steps
- `03-mcp-config-plan.md` — `.mcp.json` plan and MCP-specific setup
- `04-action-items.md` — execution ledger for the blockers above
- `05-open-questions.md` — unresolved decisions that still block admin #2
- `06-deferred.md` — things we are not doing now
- `07-canon.md` — source-of-truth map for schema, auth, onboarding, and operational rules

## Non-goals right now

- No in-app web copilot
- No “everyone gets every secret”
- No second admin until the blockers above are closed
- No pretending the checked-in repo and the live DB are already aligned

## Revision log

- 2026-04-22 — Initial terminal-first plan drafted.
- 2026-04-22 — Rewritten after multi-agent review to reflect the actual repo, dual write paths, and current blockers.
