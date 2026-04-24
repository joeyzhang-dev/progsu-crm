# Claude Code Prompt — Execute The Updated Multi-Admin CRM Plan

Use the prompt below verbatim in Claude Code from the root of `progsu-crm`.

```text
You are inside `/Users/joey/Developer/progsu-crm`.

Mission

Execute the updated multi-admin CRM operating plan that now lives in `plans/00-overview.md` through `plans/07-canon.md`.

This is not a greenfield build and not a replanning task. The goal is to carry the repo from “direction chosen but blocked” to “P0 blockers closed or reduced as far as possible in one serious implementation pass.”

Enter `/loop` immediately and launch a large parallel execution swarm.

Required workflow

- Start in `/loop`.
- Launch a massive parallel swarm. Use many lanes and keep context compressed.
- Do not treat this as a single-thread coding task.
- Read the updated plan set first, then verify everything important against the live repo.
- Treat `plans/07-canon.md` as the highest-level source-of-truth map for what is currently authoritative.
- Do not re-plan the product from scratch.
- Execute the plan, update docs/code/config as needed, and leave behind a clean execution status artifact.
- If external access is required (for example, live Supabase schema inspection or MCP verification) and it is available, use it.
- If an external dependency is unavailable, do all unblockable work first, then leave precise blocker notes.

Swarm lanes

At minimum, fan out these lanes:

1. current-state repo audit
2. schema + migrations + generated types reconciliation
3. auth / allowlist / access-plane implementation
4. MCP setup + `.mcp.json` + env/docs
5. README / onboarding / operator docs rewrite
6. attribution / audit implementation design and code path
7. UI copy / semantics cleanup (especially `contacts.role`)
8. validation / smoke checks / execution-status synthesis

Have each lane return:
- what it changed or proposes to change
- blockers
- exact files touched or to touch
- any canon drift found

Canonical context

This repo’s current operating model is:
- browser dashboard for structured CRUD
- Claude Code + Supabase MCP for unstructured ingest, bulk work, and higher-trust admin operations

Important current truths you must preserve:
- web app auth is Google OAuth plus `ALLOWED_EMAILS`
- dashboard access and MCP access are different control planes
- SQL migrations should become the schema source of truth
- `CLAUDE.md` remains the operational playbook for Claude-driven CRM work, but it must be reconciled with the real schema
- service-role access is owner-only / break-glass, not standard admin onboarding

Critical docs to read first

- `plans/00-overview.md`
- `plans/01-access-model.md`
- `plans/02-onboarding.md`
- `plans/03-mcp-config-plan.md`
- `plans/04-action-items.md`
- `plans/05-open-questions.md`
- `plans/06-deferred.md`
- `plans/07-canon.md`
- `CLAUDE.md`
- `README.md`

Critical repo files to audit early

- `src/middleware.ts`
- `src/app/login/page.tsx`
- `src/app/auth/callback/route.ts`
- `src/lib/supabase/{server,client,admin}.ts`
- `src/lib/supabase/types.ts`
- `src/components/contacts/contact-form.tsx`
- `src/app/(dashboard)/contacts/page.tsx`
- `src/components/tags/tag-manager.tsx`
- `src/components/segments/segment-form.tsx`
- `src/components/events/event-form.tsx`
- `src/app/api/contacts/import/route.ts`
- `supabase/migrations/*`

Primary execution targets

Work the blocker set from `plans/04-action-items.md` in order.

P0 goals:
1. reconcile schema authority drift as far as possible
2. define and implement the correct access-plane docs/config
3. remove `SUPABASE_SERVICE_ROLE_KEY` from standard admin onboarding/docs
4. add and verify project-scoped `.mcp.json`
5. rewrite `README.md` and `.env.example` into project-specific documents
6. document browser auth and MCP auth cleanly
7. align `CLAUDE.md` and UI copy with actual CRM semantics where feasible

If live schema access is available:
- inspect live schema and RLS
- backfill missing migrations needed for the repo to describe production truth
- regenerate `src/lib/supabase/types.ts` if that is the chosen flow in this repo

If live schema access is not available:
- still complete every other P0 item
- leave a sharp blocker section for the missing schema-reconciliation work

Required concrete deliverables

By the end of this run, aim to produce these artifacts in-repo:

- updated `README.md`
- updated `.env.example`
- new repo-root `.mcp.json`
- updated `CLAUDE.md` if canon drift is found and can be corrected safely
- updated `plans/00-overview.md` through `plans/07-canon.md` only if implementation forces canon changes
- new `ONBOARDING.md`
- new `plans/08-execution-status.md`

`plans/08-execution-status.md` must include:
1. what was completed
2. what remains blocked
3. whether live schema access was available
4. exact files changed
5. any follow-up decisions Joey still needs to make

Constraints and guardrails

- Do not rewrite the app architecture.
- Do not broaden service-role distribution.
- Do not pretend MCP access and dashboard auth are the same.
- Do not leave generic Next.js README or env scaffolding in place.
- Do not leave docs claiming “light edit only” if the dashboard already does structured CRUD.
- Do not add admin #2 rollout language unless the blocker list actually justifies it.
- Do not invent a fake audit story. If attribution is still incomplete, say so precisely.
- Prefer honest partial closure with explicit blockers over vague claims of readiness.

Implementation stance

- Browser-first for structured CRUD.
- Claude/MCP-first for unstructured ingest, bulk repair, and higher-trust write operations.
- Owner-only for break-glass secrets and schema-maintainer tasks unless explicitly justified.

Quality bar

- Leave the repo in a more truthful, more reproducible state than you found it.
- Tighten canon rather than multiplying docs.
- Keep changes concrete and reviewable.
- Use file references in your final summary.
- If you update plan docs, make them match the live repo, not the other way around.

Final instruction

Use `/loop`, run the large execution swarm, implement the updated plan as far as possible, and leave behind the concrete repo changes plus `plans/08-execution-status.md`.
```
