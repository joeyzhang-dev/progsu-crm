# 01 — Access Model

## Principle

Do not treat app access, database access, and MCP access as the same thing.

The repo currently has **three distinct control planes**:

1. **Dashboard auth**
2. **Dashboard data access**
3. **MCP / project-level privileged access**

The plan must describe them separately.

## Access planes

### A. Dashboard user

Purpose:
- sign in to the web app
- browse and use normal structured CRUD routes

How access works today:
- Google OAuth via Supabase Auth
- app gate via `ALLOWED_EMAILS`
- data access through anon/session Supabase clients plus current RLS

Required for:
- any admin who will use the browser UI

### B. CRM writer via Claude Code + MCP

Purpose:
- unstructured ingest
- bulk updates
- one-off privileged data operations

How access works:
- personal Supabase account
- personal Supabase PAT
- Claude Code installed locally
- working `.mcp.json`

This is a **privileged tool path**, not normal app auth.

### C. Owner-only break-glass / app developer

Purpose:
- run the app locally
- use service-role code paths
- run migrations
- repair schema drift
- maintain the repo itself

This tier is for Joey or explicit app maintainers only.

## Shared vs personal secrets

### Shared app/runtime values

These are project-level values for local app runtime, not default MCP onboarding:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `ALLOWED_EMAILS`

These may be shared through a password manager **only with people who actually need to run the app locally**.

### Personal, never shared

- Supabase personal access token
- Anthropic credentials

### Owner-only / break-glass

- `SUPABASE_SERVICE_ROLE_KEY`

This should **not** be part of standard admin onboarding.
Only distribute it to someone who is explicitly acting as an app maintainer and actually needs local server-role functionality.

## Shared Supabase project

- Project: `swywlhmwehsvzomxyigk.supabase.co`
- All CRM data lives here today
- Joey is the owner

Project membership alone is **not** sufficient to define app access. The web app additionally enforces `ALLOWED_EMAILS`, and MCP bypasses that app gate entirely.

## Revocation

Revocation must cover all relevant control planes.

### If a dashboard user loses access

1. Remove their email from `ALLOWED_EMAILS`
2. Remove or disable their auth access if needed
3. Confirm they can no longer sign in to the app

### If an MCP writer loses access

1. Revoke their Supabase PAT
2. Remove them from the Supabase project
3. Confirm their `.mcp.json` path can no longer execute against the project

### If a break-glass secret leaks

1. Rotate the service-role key
2. Reissue only to the minimal set of maintainers
3. Audit recent access and recent writes

## Attribution and audit

### Current reality

Today, provenance is inconsistent:

- browser writes are not all consistently attributed
- MCP writes are not durably attributable at the DB layer

That is acceptable for a single operator, but **not** for admin #2.

### New rule

Before admin #2:

- every mutable path must have an actor story
- both browser and MCP writes must be attributable

Minimum acceptable target:

- append-only audit table
- actor identity captured for both authenticated UI sessions and MCP sessions
- documented source of actor identity

Preferred direction:

- app users: derive actor from auth session
- MCP users: require session variable / explicit operator identity that DB triggers capture

## What this plan no longer assumes

- It no longer assumes all admins need `.env.local`
- It no longer assumes all admins need `SUPABASE_SERVICE_ROLE_KEY`
- It no longer assumes project membership is enough for app access
- It no longer assumes PAT revocation alone is a full offboarding procedure
