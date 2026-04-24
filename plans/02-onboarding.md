# 02 — Onboarding Plan

**Goal**: after the blockers are closed, a new admin can reach browser access and MCP access with a predictable, testable process.

This is a **gated onboarding plan**. It is not active until the blockers in `00-overview.md` and `04-action-items.md` are complete.

## Success criteria

An admin is onboarded only when they can do both:

1. sign into the web app and successfully use the dashboard
2. run a safe Claude Code + MCP read against the correct project

Their first real production write remains supervised.

## Two-track onboarding

### Track A — Dashboard access

Target: ~10–15 minutes

Steps:
1. Accept the Supabase invite
2. Confirm Google account email is added to `ALLOWED_EMAILS`
3. Sign in through `/login`
4. Reach `/contacts`
5. Verify normal app browsing works

Verification:
- browser login works
- no unauthorized redirect
- `/contacts` loads

### Track B — Claude Code + MCP access

Target: ~10–15 minutes once `.mcp.json` is checked in and tested

Steps:
1. Generate personal Supabase PAT
2. Install and authenticate Claude Code
3. Clone the repo
4. Export the MCP token env var expected by `.mcp.json`
5. Run `claude` in the repo
6. Verify a safe read such as listing tables or describing schema

Verification:
- MCP connects successfully
- read hits the correct project
- no secret values need to be copied into git-tracked files

## Supervised first production write

This is a separate stage from setup.

Target: ~10–15 minutes

Requirements:
- Joey present
- low-stakes input
- Claude previews the intended change
- admin confirms before execution
- post-write verification in the browser UI
- audit/provenance checked if implemented

## New definition of “onboarded”

A new admin is onboarded when they can do all of the following:

- explain the difference between dashboard access and MCP access
- sign in to the web app successfully
- run a safe MCP read successfully
- describe the dedupe-by-email rule
- describe the notes-are-append-only rule
- explain that `contacts.role` is a professional title, not a CRM category
- know when to use browser CRUD vs Claude/MCP

## Current blocker note

Do **not** invite admin #2 yet. This plan depends on:

- working `.mcp.json`
- corrected `.env.example`
- project-specific README
- schema/migration reconciliation
- access and audit decisions being implemented or explicitly accepted

## Future `ONBOARDING.md`

Once the blockers are closed, `ONBOARDING.md` should become the copy-paste execution guide.

This planning doc should remain the shorter policy and sequencing doc.
