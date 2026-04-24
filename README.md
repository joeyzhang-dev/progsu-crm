# progsu CRM

Internal contact-ops tool for **progsu** (a student-run tech org at Georgia State University) and **Hacklanta** (their hackathon). Used to manage a network of sponsors, alumni, industry professionals, HR contacts, recruiters, and event participants.

## Two admin surfaces

- **Dashboard** — a Next.js web app for structured CRUD: browsing contacts, managing tags/segments/events, editing single records, CSV import.
- **Claude Code + Supabase MCP** — a terminal-based workflow for unstructured ingest (emails, rosters, meeting notes) and bulk repair. Primary interface for turning messy inputs into structured CRM records.

These are separate control planes — dashboard access is gated by Google OAuth + an email allowlist; MCP access is gated by a per-admin Supabase personal access token. See `plans/01-access-model.md` for the full access model.

## Using the CRM

If you're an admin looking to use this (not develop it), start with **[`docs/team-guide.md`](docs/team-guide.md)** — it has the mental model, a flow-chart of the data flow, common workflows, and the 7 intelligence queries the CRM is built to answer. Setup instructions live in [`ONBOARDING.md`](ONBOARDING.md).

## Status

Single-operator today (Joey). Rollout to additional admins is currently blocked on the P0 items in `plans/04-action-items.md`; see `plans/08-execution-status.md` for the current execution state.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 + shadcn/ui (Base UI, not Radix)
- Supabase (Postgres + Auth + RLS)
- Google OAuth; allowlist via `ALLOWED_EMAILS`
- Deployed on Vercel Pro

## Running the dev server

```bash
git clone https://github.com/progsu/progsu-crm.git
cd progsu-crm
npm install

cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_* and ALLOWED_EMAILS from the team password
# manager. Leave SUPABASE_SERVICE_ROLE_KEY blank unless you are an explicit
# app maintainer (see .env.example and plans/01-access-model.md).

npm run dev
```

Open <http://localhost:3000> and sign in with a Google account that's listed in `ALLOWED_EMAILS`.

## Claude Code + Supabase MCP setup

The repo-root `.mcp.json` wires the Supabase MCP to this project. To use it:

1. Generate a Supabase personal access token at <https://supabase.com/dashboard/account/tokens>.
2. Export it in your shell (add to `~/.zshrc` or `~/.bashrc` so Claude Code picks it up automatically):
   ```bash
   export SUPABASE_ACCESS_TOKEN=sbp_...
   ```
3. Open a new terminal, run `claude` inside this repo, and ask *"list the tables in our Supabase project"* to verify MCP connectivity.

The PAT is personal. Never commit it. Never paste it into `.env.local`. Never share it between admins — revocation becomes per-admin, not a shared-secret rotation.

## Project layout

```
src/
  app/
    (dashboard)/       authenticated dashboard routes
    api/               server routes (contact import, segment preview)
    auth/              OAuth callback
    login/             sign-in page
  components/          UI (contacts, events, segments, tags, shared ui)
  lib/
    supabase/          three clients: client, server, admin (owner-only)
    segments.ts        dynamic-segment filter evaluator
  middleware.ts        auth + allowlist gate
supabase/
  migrations/          schema source of truth (timestamped filenames)
  config.toml          local Supabase dev config
plans/                 operating plan, access model, onboarding plan, open questions
ONBOARDING.md          step-by-step guide for new admins
CLAUDE.md              operational playbook for Claude Code + Supabase MCP work
AGENTS.md              note about Next.js 16 breaking changes
.mcp.json              project-scoped Supabase MCP config
```

## Before editing

- Schema changes → read `plans/07-canon.md`. Migrations under `supabase/migrations/` are the schema source of truth; `src/lib/supabase/types.ts` is generated.
- Ingest / tag / data conventions → read `CLAUDE.md`.
- Adding a new admin → read `ONBOARDING.md` and the P0 blockers in `plans/04-action-items.md` before doing anything.

## License

Private. Internal use only.
