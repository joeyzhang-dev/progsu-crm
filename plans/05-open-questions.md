# 05 — Open Questions

Questions that gated admin #2 rollout. Status after the 2026-04-22 autonomous execution run is shown for each.

## Q1. What is the schema source of truth? — RESOLVED

**Answer**: live Supabase schema. `supabase/migrations/` was backfilled from DB-canonical SQL (via `supabase_migrations.schema_migrations`) — 4 existing files renamed to timestamp format, 9 new files added. The repo now describes production truth. See `plans/08-execution-status.md` for the full list.

## Q2. What is the durable authorization model for the web app? — RESOLVED (near term)

**Answer**: `ALLOWED_EMAILS` allowlist plus fail-closed behavior shipped in `src/middleware.ts` and `src/app/auth/callback/route.ts`. When `ALLOWED_EMAILS` is empty, the app rejects all sign-ins unless `ALLOW_ALL=true` is set.

Acceptable for small-team use (2–5 admins). Revisit when:

- admin count grows past ~10, or
- a non-engineer needs a scoped admin role (e.g. read-only).

At that point, consider an `admins` table + self-service add/remove flow.

## Q3. What is the minimum acceptable attribution model? — RESOLVED AND APPLIED

**Answer**: `public.audit_log` + AFTER INSERT/UPDATE/DELETE triggers on all 8 public tables + `public.set_actor(email text)` RPC.

Applied via:

- `20260422201836_audit_log_v1` — initial DDL.
- `20260422202315_audit_log_v2_fix_row_pk` — fix for a trigger bug where `COALESCE(NEW, OLD)->>'col'` was used on a row type.

Smoke-tested on 2026-04-22 — all five trigger paths (INSERT, UPDATE, DELETE, INSERT with SET LOCAL session var, DELETE outside BEGIN) captured correctly.

Attribution paths:

- **Dashboard writes**: `auth.uid()` captured from JWT (`actor_source='jwt'`).
- **MCP writes**: `CLAUDE.md` instructs prepending `SET LOCAL app.actor = 'mcp:<email>'` in the same SQL payload as each write (`actor_source='session'`).
- **Neither set**: `actor_source='unknown'` — catchable via periodic alert on `WHERE actor_source='unknown'`.

## Q4. What exact Supabase MCP invocation should `.mcp.json` use? — CONFIG RESOLVED

**Answer**: `.mcp.json` at repo root uses the standard Supabase-documented invocation:

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": [
        "-y",
        "@supabase/mcp-server-supabase@latest",
        "--project-ref=swywlhmwehsvzomxyigk"
      ],
      "env": { "SUPABASE_ACCESS_TOKEN": "${SUPABASE_ACCESS_TOKEN}" }
    }
  }
}
```

**Remaining step**: clean-machine verification. The first admin onboarding validates end-to-end. If it fails, adjust per the installed MCP's docs at the time.

## Q5. Does admin #2 need local app runtime access or only dashboard + MCP? — RESOLVED

**Answer**: only admins who run the dev server locally need `.env.local`. Documented in `.env.example`, `README.md`, and `ONBOARDING.md`. Most admins only need dashboard access + their own Supabase PAT for MCP.

## Q6. What Anthropic plan is required for admins? — RESOLVED

**Answer**: **Claude Pro** minimum.

Sufficient for the CRM ingest volume a single admin generates in typical use. Claude Max is only worth paying for on heavy parallel-agent workdays. API-key-based access is possible but has different Claude Code feature entitlements and is not recommended for ordinary admins.

Documented in `ONBOARDING.md` Track B step 2.

## Q7. Do we require a sandbox/staging Supabase project before admin #2? — ANSWERED

**Answer**: strongly recommended but **not blocking** admin #2.

Rationale: audit triggers + dashboard RLS (authenticated-only) + the supervised first-write protocol in `ONBOARDING.md` together provide enough protection that a non-malicious admin can't destroy data in their first few sessions. Recovery is possible via `audit_log`.

Provision a staging project when any of the following is true:

- we want to dry-run risky bulk operations before prod,
- prompt/model experimentation starts causing regressions we only catch late,
- a third admin joins and the supervised-first-write protocol becomes a scaling tax.
