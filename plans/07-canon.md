# 07 — Canon / Source Of Truth

This file defines what is authoritative until the repo is reconciled.

## Current canon map

| Domain | Current authority | Status | Notes |
|---|---|---|---|
| Product / operating model | `plans/00-overview.md` + this file | active | Treat browser CRM + Claude/MCP as the intended operating model |
| Web app auth behavior | live code in `src/middleware.ts`, `src/app/login/page.tsx`, `src/app/auth/callback/route.ts` | active | Google OAuth + `ALLOWED_EMAILS` is real today |
| Checked-in schema | `supabase/migrations/*` | incomplete | Repo does not yet describe the full live schema |
| Generated client schema | `src/lib/supabase/types.ts` | derived but ahead of migrations | Use as evidence of live DB shape, not as primary schema authority |
| CRM ingestion/data conventions | `CLAUDE.md` | active but must be reconciled with schema and UI copy | Especially important for `contacts.role`, notes, tags |
| MCP setup | `plans/03-mcp-config-plan.md` | draft / unresolved | Not authoritative until verified with a working `.mcp.json` |
| Onboarding execution | future `ONBOARDING.md` | not written yet | `plans/02-onboarding.md` is policy/sequence, not step-by-step execution |

## Temporary rule while drift exists

Until missing migrations are backfilled:

- do **not** claim the repo’s checked-in schema fully represents production
- do **not** onboard admin #2
- do **not** treat `CLAUDE.md` alone as enough for safe multi-admin production writes

## Required reconciliation order

1. inspect live schema and live RLS
2. backfill missing migrations
3. regenerate `src/lib/supabase/types.ts`
4. reconcile `CLAUDE.md`
5. update onboarding and MCP setup docs

## Freshness rule

Before any MCP write session:

- pull latest repo changes
- read the current `CLAUDE.md`
- confirm the repo still matches the database assumptions you are about to use

If the repo and live DB differ materially, stop and fix canon before scaling usage.
