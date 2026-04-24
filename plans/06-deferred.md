# 06 — Deferred Work

These are still deferred, but the triggers are now framed against the real repo and operating model.

## Not doing now: in-app AI copilot

What it would be:
- a browser-side copilot inside the CRM

Why not now:
- Claude Code already handles unstructured ingest better
- the dashboard already covers structured CRUD directly
- adding a copilot now expands prompt-injection and attribution surface before the current dual-write-path model is even stabilized

Reopen when:
- the terminal path becomes a real team tax
- multiple admins need shared chat-state or inline copiloting
- browser-side context is required for a workflow Claude Code cannot handle well

## Not doing now: broad service-role distribution

What it would be:
- every admin gets `SUPABASE_SERVICE_ROLE_KEY`

Why not now:
- unnecessary blast radius
- not justified by current shipped features

Reopen when:
- a specific maintainer role needs local server-role development access

## Not doing now: “trust the docs” attribution

What it would be:
- rely on `CLAUDE.md`, supervision, and etiquette for write provenance

Why not now:
- insufficient once admin #2 exists

This is not a future nice-to-have anymore. Real attribution is effectively promoted into the blocker set in `04-action-items.md`.

## Not doing now: scheduled Claude jobs

What it would be:
- cron-based digests, stale-contact surfacing, automated follow-up queues

Why not now:
- core access/audit/schema issues matter more

Reopen when:
- manual recurring work becomes an operational burden

## Not doing now: formal eval set for Claude ingest

Why not now:
- first stabilize schema and dual write paths

Reopen when:
- prompt changes or model changes start causing regressions
- more than one operator is doing frequent MCP-based ingest
