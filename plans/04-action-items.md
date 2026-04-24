# 04 — Action Items

Execution ledger for making the multi-admin plan real.

## Blockers before admin #2

| Priority | Item | Why now | Owner | Exit criteria |
|---|---|---|---|---|
| P0 | Dump live schema + live RLS, backfill missing SQL migrations, regenerate `src/lib/supabase/types.ts` | Repo truth is split across incomplete migrations, generated types, and `CLAUDE.md` | Joey | Repo can reproduce live schema and types cleanly |
| P0 | Define schema authority in `plans/07-canon.md` | No onboarding or review process is safe until canon is explicit | Joey | One documented source of truth exists for schema and auth |
| P0 | Decide and implement attribution for both UI and MCP writes | Multi-admin writes are unsafe without durable provenance | Joey | Audit mechanism exists or is explicitly accepted as a risk with compensating controls |
| P0 | Remove service-role from standard admin onboarding | Current plan overshares secrets | Joey | `SUPABASE_SERVICE_ROLE_KEY` is owner-only in docs and practice |
| P0 | Add project-scoped `.mcp.json` and verify exact invocation | MCP setup is still hypothetical | Joey | Clean-machine `list tables` succeeds via Claude Code |
| P0 | Rewrite `.env.example` and `README.md` | Current scaffolding is generic and incomplete | Joey | New admin can tell what is shared, personal, and owner-only |
| P0 | Document dashboard auth explicitly (`ALLOWED_EMAILS`, Google login) | App auth is missing from onboarding plan | Joey | Browser login path is in docs and verified |
| P1 | Write `ONBOARDING.md` | Needed after blockers above are closed | Joey | A new admin can self-serve setup through MCP read verification |
| P1 | Run a clean-machine onboarding dry run | Docs are unproven until tested | Joey + second admin | Zero-guess run succeeds |

## Immediate rewrite tasks

- [ ] Rewrite `README.md` from stock Next.js scaffold to project-specific setup
- [ ] Add `.mcp.json`
- [ ] Rewrite `.env.example`
- [ ] Add `plans/07-canon.md`
- [ ] Update `CLAUDE.md` to align with actual schema authority once backfilled
- [ ] Align UI placeholders and form copy with CRM semantics, especially `contacts.role`

## First non-owner admin rollout gate

Admin #2 is allowed only after:

- all P0 items above are complete
- browser login works
- MCP read works
- first supervised write checklist exists
- revocation checklist exists

## Deferred after admin #2

- staging/sandbox project formalization if not already done
- shared evaluation set for Claude ingest quality
- scheduled Claude jobs
- web copilot
