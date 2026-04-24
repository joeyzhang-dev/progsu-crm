# 03 — MCP Config Plan

**Goal**: make Claude Code + Supabase MCP reproducible in this repo with one documented personal token export and a checked-in `.mcp.json`.

## Important boundary

`.mcp.json` only solves the **privileged tool path**.

It does **not** solve:

- browser auth
- `ALLOWED_EMAILS`
- dashboard authorization
- schema/RLS review
- attribution/audit

Those must be handled elsewhere in the plan set.

## Deliverables

### 1. Checked-in `.mcp.json`

Repo root, using a personal token env var and the pinned project ref.

Draft shape:

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": [
        "-y",
        "@supabase/mcp-server-supabase",
        "--project-ref=swywlhmwehsvzomxyigk"
      ],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "${SUPABASE_ACCESS_TOKEN}"
      }
    }
  }
}
```

Still unresolved until verified:

- exact package name
- exact env var name
- exact flags for the installed MCP build

### 2. `.env.example` cleanup

It should stop being a generic scaffold and become project-specific.

At minimum:

- document `ALLOWED_EMAILS`
- distinguish shared app runtime values from personal MCP credentials
- remove `SUPABASE_SERVICE_ROLE_KEY` from standard admin onboarding guidance
- document that MCP token belongs in shell env, not `.env.local`

### 3. README update

README should stop being the Next.js default and point to:

- what this product actually is
- browser auth requirements
- MCP setup
- plans and onboarding docs

## Verification path

Before merging MCP setup:

1. confirm the exact MCP invocation on Joey’s machine
2. test `.mcp.json` locally with Joey’s personal PAT
3. verify the MCP points to the correct project
4. run a clean-machine onboarding trial

## Security guidance

- use personal PATs only
- never commit PATs
- do not put PATs in `.env.local`
- do not treat MCP access as equivalent to app auth
- do not distribute service-role as part of MCP onboarding

## Strong recommendation

If practical, use a non-production sandbox or staging Supabase project for:

- onboarding dry runs
- MCP prompt experimentation
- risky bulk operation testing

Production MCP access should be intentional, limited, and auditable.
