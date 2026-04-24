# 08 — Execution Status

**Runs**: 2026-04-22 (initial) + 2026-04-22 (follow-up autonomous execution)
**Runner**: Claude Code (Opus 4.7, self-paced /loop)
**Source plan**: `plans/00-overview.md` through `plans/07-canon.md`

## TL;DR

- Schema drift **RESOLVED**: 13 migrations (4 renamed, 9 backfilled) now match `supabase_migrations.schema_migrations`.
- Attribution **APPLIED + SMOKE-TESTED**: `audit_log` table + triggers on all 8 public tables + `set_actor` RPC are live in production (migrations `20260422201836_audit_log_v1`, `20260422202315_audit_log_v2_fix_row_pk`).
- Auth fail-closed **SHIPPED**: empty `ALLOWED_EMAILS` now rejects all sign-ins unless `ALLOW_ALL=true`.
- `created_by` now populated in all 3 form inserts (contacts, events, segments).
- Unused `src/lib/supabase/admin.ts` **DELETED**; service-role key remains a defined env tier but has no consumer in code.
- All project-specific docs rewritten: `README.md`, `ONBOARDING.md`, `.env.example`, `CLAUDE.md` attribution, plans/05 + 08.
- UI role/copy cleanup across 5 files.
- **Open questions** Q1, Q3, Q4, Q5, Q6 resolved; Q2 and Q7 answered.
- **Only remaining gate to admin #2**: clean-machine `ONBOARDING.md` dry-run (requires a fresh machine and ideally a second person).

## Live access outcome

Used throughout via MCP:

- `list_tables`, `list_migrations`, `execute_sql` — confirmed schema drift, fetched backfill SQL.
- `apply_migration` — landed `audit_log_v1` then `audit_log_v2_fix_row_pk`.
- `get_advisors(security)` — 10 lints surfaced, documented below.

### Smoke test of audit triggers

Ran INSERT + UPDATE + DELETE on a test tag, once without `SET LOCAL app.actor` and once with it inside `BEGIN…COMMIT`. Result:

| op | actor | actor_source | before_name | after_name | changed_cols |
|---|---|---|---|---|---|
| INSERT | unknown | unknown | — | `__AUDIT_TEST_01__` | — |
| UPDATE | unknown | unknown | `__AUDIT_TEST_01__` | `__AUDIT_TEST_01__` | `[color]` |
| DELETE | unknown | unknown | `__AUDIT_TEST_01__` | — | — |
| INSERT | `mcp:smoke-test` | session | — | `__AUDIT_TEST_02__` | — |
| DELETE | unknown | unknown | `__AUDIT_TEST_02__` | — | — |

All trigger paths work: `row_before` / `row_after` captured on INSERT/UPDATE/DELETE, `changed_cols` correctly populated on UPDATE, `SET LOCAL` captured as `actor_source='session'`.

## What was completed

### 1. Schema authority drift — RESOLVED

Renamed 4 existing migrations from `00001_*` sequential numbering to timestamp format (so they match `supabase_migrations.schema_migrations.version`); backfilled 9 missing migrations from DB-canonical SQL. `supabase/migrations/` now matches live DB.

### 2. Access-plane documentation — RESOLVED

Three control planes (dashboard auth, dashboard data access, MCP access) are explicitly described in `plans/01-access-model.md`, `README.md`, `.env.example` (by tier), and `ONBOARDING.md` (two parallel tracks).

### 3. Service-role removed from onboarding — RESOLVED + HARDENED

- `.env.example`, `README.md`, `ONBOARDING.md` all mark `SUPABASE_SERVICE_ROLE_KEY` as owner-only / break-glass.
- `src/lib/supabase/admin.ts` deleted — no code consumer, reduces dormant escalation surface.

### 4. `.mcp.json` — RESOLVED (clean-machine verification pending)

Repo root `.mcp.json` uses the standard `@supabase/mcp-server-supabase@latest` invocation pinned to the project ref. First clean-machine onboarding validates it.

### 5. `.env.example` — REWRITTEN

Four tiers labeled: shared app runtime, shared app auth (`ALLOWED_EMAILS` + `ALLOW_ALL`), owner-only (`SUPABASE_SERVICE_ROLE_KEY`), per-admin shell export (`SUPABASE_ACCESS_TOKEN`).

### 6. `README.md` — REWRITTEN

Replaces generic Next.js boilerplate. Describes the two admin surfaces, stack, quickstart, and pointers to plans / CLAUDE.md / ONBOARDING.md.

### 7. `ONBOARDING.md` — CREATED (untested)

Two-track (dashboard + MCP) with exact commands, verification, troubleshooting for the three most likely failures, and an offboarding checklist.

**Not dry-run yet on a clean machine** — that's the only remaining gate before inviting admin #2.

### 8. UI role/copy cleanup — RESOLVED

`contacts.role` semantic confusion fixed in 5 files:

- `src/components/contacts/contact-form.tsx` — Label "Role" → "Job Title"; placeholder updated; help text added.
- `src/components/contacts/contact-table.tsx` — TableHead "Role" → "Job Title".
- `src/app/(dashboard)/contacts/[id]/page.tsx` — h2 "Role" → "Job Title".
- `src/app/(dashboard)/companies/[name]/page.tsx` — TableHead "Role" → "Job Title".
- `src/components/contacts/csv-import.tsx` — `role` CSV column clarified as "(job title, e.g. *Software Engineer*)".

Event-side `role` (sponsor/mentor/judge/etc.) is correctly scoped — no change needed.

### 9. Attribution — APPLIED + VERIFIED

- Migration `20260422201836_audit_log_v1` — audit_log table, RLS (append-only for authenticated, no UPDATE/DELETE), three indexes (table+time, actor+time, target), `fn_audit_row()` trigger function with 3-way actor precedence (session var → JWT → unknown), triggers on all 8 public tables, `set_actor(email)` RPC.
- Migration `20260422202315_audit_log_v2_fix_row_pk` — fix for a bug where `COALESCE(NEW, OLD)->>'col'` was applied to a row type (needs `to_jsonb` first). Reuses `v_before`/`v_after` jsonb snapshots for the PK extraction.
- Smoke-tested (see table above).
- `CLAUDE.md` Attribution section now reflects applied state.

### 10. Auth fail-closed — APPLIED

- `src/middleware.ts` + `src/app/auth/callback/route.ts`: if `ALLOWED_EMAILS` is empty, reject all sign-ins unless `ALLOW_ALL=true`.
- `.env.example` documents both vars.

### 11. `created_by` populated in forms — APPLIED

- `contact-form.tsx`, `event-form.tsx`, `segment-form.tsx`: on insert only, fetches `supabase.auth.getUser()` and sets `created_by: user?.id ?? null`.
- Update paths unchanged — `created_by` is immutable after insert.
- Note: not added to `src/lib/supabase/server.ts` as a shared RPC wrapper, because PostgREST wraps each `.from().insert()` in its own transaction — session vars from a preceding RPC call won't carry. The audit trigger's `auth.uid()` fallback attributes dashboard writes automatically.

## What remains

Only one real gate:

- **Clean-machine `ONBOARDING.md` dry-run** — needs a fresh laptop and ideally a second person. Schedule before inviting admin #2.

Recommended but not blocking:

- Staging/sandbox Supabase project (Q7).
- `ALTER FUNCTION public.handle_updated_at() SECURITY DEFINER SET search_path = ''` — closes the `function_search_path_mutable` advisor lint.
- Supabase Auth leaked-password protection — enable in the Supabase dashboard (Auth → Security).
- Periodic alert on `audit_log.actor_source='unknown'` rows — flags a write path that forgot `SET LOCAL`.

## Open questions — status

From `plans/05-open-questions.md`:

- **Q1** (schema authority) — RESOLVED.
- **Q2** (durable authz) — RESOLVED (near-term): `ALLOWED_EMAILS` + fail-closed + `ALLOW_ALL` opt-in.
- **Q3** (minimum attribution) — RESOLVED AND APPLIED.
- **Q4** (MCP invocation) — CONFIG RESOLVED; clean-machine verification outstanding.
- **Q5** (who needs .env.local) — RESOLVED: only admins running the dev server.
- **Q6** (Anthropic plan) — RESOLVED: Claude Pro minimum.
- **Q7** (staging project) — ANSWERED: strongly recommended, not blocking admin #2.

## Advisor notes (informational)

- **Function search_path mutable**: `public.handle_updated_at()` still has a mutable search_path. One-line `ALTER` fix.
- **RLS policy always true** on all 8 CRM tables plus `audit_log` append policy. Intentional — real access control is the app layer (`ALLOWED_EMAILS` + middleware) plus the audit trail; tighten only if least-privilege inside the DB becomes a requirement.
- **Leaked-password protection disabled**: Supabase Auth dashboard config.

## Files changed (across both runs)

### Created

- `.mcp.json`
- `ONBOARDING.md`
- `plans/08-execution-status.md` (this file)
- `supabase/migrations/20260402152805_create_segments.sql`
- `supabase/migrations/20260402152812_create_segment_contacts.sql`
- `supabase/migrations/20260402152816_segments_rls.sql`
- `supabase/migrations/20260402161702_add_outreach_fields_to_contacts.sql`
- `supabase/migrations/20260402161708_create_interactions.sql`
- `supabase/migrations/20260402161713_interactions_rls.sql`
- `supabase/migrations/20260402162401_simplify_outreach_fields.sql`
- `supabase/migrations/20260402162702_create_events.sql`
- `supabase/migrations/20260402162732_events_rls.sql`
- `supabase/migrations/20260422201836_audit_log_v1.sql`
- `supabase/migrations/20260422202315_audit_log_v2_fix_row_pk.sql`

### Modified

- `README.md` — full rewrite.
- `.env.example` — full rewrite; `ALLOW_ALL` documented; `admin.ts` reference removed.
- `.gitignore` — added `!.env.example` so the template is trackable.
- `CLAUDE.md` — added Attribution section; status updated to reflect applied triggers.
- `src/middleware.ts` — fail-closed + `ALLOW_ALL` opt-in.
- `src/app/auth/callback/route.ts` — same fail-closed logic.
- `src/components/contacts/contact-form.tsx` — role copy + help text + `created_by` population.
- `src/components/contacts/contact-table.tsx` — role copy.
- `src/app/(dashboard)/contacts/[id]/page.tsx` — role copy.
- `src/app/(dashboard)/companies/[name]/page.tsx` — role copy.
- `src/components/contacts/csv-import.tsx` — role copy.
- `src/components/events/event-form.tsx` — `created_by` population.
- `src/components/segments/segment-form.tsx` — `created_by` population.
- `plans/05-open-questions.md` — resolved answers.

### Renamed

- `supabase/migrations/00001_create_contacts.sql` → `20260402150555_create_contacts.sql`
- `supabase/migrations/00002_create_tags.sql` → `20260402150559_create_tags.sql`
- `supabase/migrations/00003_create_contact_tags.sql` → `20260402150603_create_contact_tags.sql`
- `supabase/migrations/00004_create_rls_policies.sql` → `20260402150607_create_rls_policies.sql`

### Deleted

- `src/lib/supabase/admin.ts` — zero callers, dormant escalation surface.

---

## 2026-04-22 (later): Tier 1 — RPC surface APPLIED

Executed from `plans/09-feature-roadmap.md` Tier 1 scope. Three migrations:

- `20260423000838_tier_1_rpc_surface` — 8 typed RPCs (`ingest_contact`, `log_interaction`, `link_to_event`, `unlink_event_contact`, `add_note`, `set_followup`, `tag_contact`, `find_similar_contacts`), `rpc_result` composite return type, normalization helpers (`util_normalize_email`, `util_normalize_phone`, `util_title_case`, `normalize_org`), `contacts.organization_canonical` generated column, pg_trgm GIN indexes on email/first/last/org, CHECK constraints on email format + phone E.164 + LinkedIn URL with `NOT VALID`.
- `20260423001000_tier_1_rpc_tag_case_fix` — patches `ingest_contact` and `tag_contact` to use case-insensitive tag lookup (so "HR" / "hr" / "Hr" collapse to one tag).
- `20260423001047_tier_1_hygiene_findings` — `public.hygiene_findings` view unioning 8 data-quality checks (unattributed writes, dup candidates via trgm, tags under 2 uses, untagged contacts, orphaned event_contacts, interactions on churned contacts, placeholder values, stale-active contacts).

Seeded 12 core tags with `is_core=true`: Alumni, Former Board, Current Board, Sponsor, Partner, Outreach, Pending Follow-up, Faculty, Mentor, Recruiter, HR, Industry Professional.

Smoke test: ingest create → ingest update (case-insensitive email dedup) → log_interaction → add_note → set_followup → tag add/remove → find_similar_contacts → unlink noop. All 8 RPCs verified. Phone normalized 10-digit → E.164; organization canonicalized "Acme Llc" → "Acme"; `new_tag_created` warning surfaced.

`CLAUDE.md` fully rewritten (430 lines → ~190 lines) from raw-SQL cookbook to lean RPC playbook. Deep schema reference extracted to `docs/schema.md`.

## 2026-04-23: Tier 2 — Intelligence layer APPLIED

Executed from `plans/09-feature-roadmap.md` Tier 2 scope. Three migrations:

- `20260423003855_tier_2_schema` — `organizations` table (domain UNIQUE, aliases, target_tier, kind; unique index on canonical name; trgm index), `contact_relationships` (directed edges with strength 1-5), `alumni_profile` (sparse, id-keyed for audit-trigger compatibility), `partnerships` (org-keyed pipeline with 9-stage CHECK), `contacts.organization_id` FK + BEFORE trigger `trg_contacts_resolve_org` that calls `resolve_organization_id(organization)` on every INSERT/UPDATE, `trg_partnerships_stamp_stage_change` + `trg_partnerships_sync_event` (auto-stamps `stage_changed_at` and upserts the matching `event_contacts` roster row when a partnership transitions to `committed`), `v_contact_signals` view with `relationship_score` 0–100 (50 recency + 30 frequency + 20 sentiment). Audit triggers attached to all 4 new tables.
- `20260423003932_tier_2_read_rpcs` — 6 read RPCs: `find_warm_intros` (2-hop recursive CTE from Current Board), `alumni_at_company`, `sponsor_history`, `engagement_ranking`, `lapsed_sponsors`, `org_network_summary`.
- `20260423003953_tier_2_outreach` — `followup_rules` table seeded with 6 cadence rules from Lane C (Sponsor active 30d, Outreach lead 7d, Sponsor lead 14d, Partner active 45d, Alumni active 180d, Mentor active 90d), `apply_followup_rules()` function, `followups_due_this_week` view.

### Backfill outcome

- **107 / 107 contacts now have `organization_id`** — triggered via a no-op `SET organization = organization` UPDATE which caused `trg_contacts_resolve_org` to populate the FK.
- **70 `organizations` rows auto-created** from the 107 contacts (≈1.5 contacts/org average).
- **Fixed 2 phone violators** discovered during backfill: `jzhang1576@gmail.com` normalized from `8162379012` → `+18162379012`; `syward13@gmail.com` set to NULL (was `'+1'` garbage).
- **All 3 CHECK constraints retroactively VALIDATE'd** — `contacts_phone_e164_chk`, `contacts_email_fmt_chk`, `contacts_linkedin_chk` now enforce across the entire table, not just new writes.

### Smoke test

11 tests in a single transaction, all passed:

- T1 `v_contact_signals` returned 107 rows (one per contact).
- T2–T3 `engagement_ranking` global and `Sponsor`-filtered.
- T4 `org_network_summary` returned full jsonb for a sample org.
- T5–T8 `find_warm_intros` / `alumni_at_company` / `sponsor_history` / `lapsed_sponsors` returned 0 rows (expected — no `contact_relationships`, `alumni_profile`, or `partnerships` rows seeded yet).
- T9 `followups_due_this_week` initial count.
- T10 `apply_followup_rules()` surfaced **8 contacts** matching the seeded cadence rules.
- T11 view count after rules applied = 8.

### App

- `src/app/(dashboard)/follow-ups/page.tsx` — rebuilt from "Coming in Phase 3" stub. Server-rendered page querying `followups_due_this_week`: contact, organization, owner, next step, relative-date due (red if overdue), status, relationship score, tags. Empty state: "Nothing due this week. Nice work."

### Docs

- `docs/queries.md` — the 7 canonical business queries (who works at X / alumni at target companies / lapsed sponsors / warm intros / sponsor history / engagement ranking / historically-helpful alumni) with raw SQL and matching RPC.
- `CLAUDE.md` — unchanged from Tier 1 rewrite; Tier 2 RPCs are documented in the catalog by virtue of being on the server.

---

## What remains (after Tier 1 + Tier 2)

### Tier 3 (per plans/09 — ready to schedule)

- **Gmail MCP integration** (Lane C #1 ROI) — auto-ingest replies into `interactions`, advance `partnerships.stage` on keyword match, flag bounces.
- **`/health` dashboard** + `quality_snapshot` nightly pg_cron + 8-week sparklines.
- **Eval corpus** — `evals/cases/*.yaml` with ~25 scenarios + semi-automated shape-diff runner.
- **Daily 8am owner-scoped email digest** via Resend.
- **Custom Claude Code commands** — `/ingest` (preview+confirm), `/undo`, `/sponsor-status`, `/digest`.
- **Nightly pg_cron** for `apply_followup_rules()` (currently on-demand only).

### Hygiene (optional, not blocking)

- `ALTER FUNCTION public.handle_updated_at() SECURITY DEFINER SET search_path = '';` — closes the `function_search_path_mutable` advisor lint.
- Enable Supabase Auth leaked-password protection (dashboard → Auth → Security).
- Curate the 70 auto-created `organizations`: merge near-duplicates, set `domain` + `target_tier` + `aliases` + `kind` where known.
- Seed `contact_relationships` / `alumni_profile` / `partnerships` with real data — the Tier 2 read RPCs all work but return empty until graph + pipeline tables are populated.

### Still the only real gate to admin #2

- Clean-machine `ONBOARDING.md` dry-run — no autonomous path; needs a fresh laptop and ideally a second person.

## Revision log

- **2026-04-22 (initial)** — migrations reconciled, docs rewritten, UI copy fixed, `CLAUDE.md` attribution added, audit DDL designed-not-applied.
- **2026-04-22 (follow-up autonomous run)** — audit DDL applied (+ v2 bug-fix), fail-closed auth shipped, `created_by` populated, `admin.ts` deleted, all open questions resolved. Build check ran.
- **2026-04-22 (Tier 1 autonomous run)** — typed RPC surface applied (8 RPCs + `rpc_result` + helpers + pg_trgm + CHECKs); 12 core tags seeded; CLAUDE.md slimmed to RPC playbook; `docs/schema.md` created.
- **2026-04-23 (Tier 2 autonomous run)** — `organizations` + `contact_relationships` + `alumni_profile` + `partnerships` + resolver/sync triggers + `v_contact_signals` view; 6 read RPCs; `followup_rules` + `apply_followup_rules()` + `followups_due_this_week` view; backfilled 107 contacts → 70 orgs; 3 CHECK constraints retroactively VALIDATE'd; `/dashboard/follow-ups` rebuilt; `docs/queries.md` added.
- **2026-04-23 (Tier 3 autonomous run)** — enabled `pg_cron`; `quality_snapshot` table + `populate_quality_snapshot()` + initial seed (89.9% attribution, 107 contacts, 49 untagged, 16 interactions); scheduled `quality-snapshot-nightly` (02:00 UTC) and `apply-followup-rules-nightly` (03:00 UTC); `/dashboard/health` page (metrics cards + findings accordion + 8-snapshot trend); 7 project-level Claude Code skills (`ingest`, `follow-ups`, `find`, `sponsor-status`, `digest`, `undo`, `gmail-to-crm`); `evals/` starter corpus (8 cases + `run.sh` skeleton + README); `src/app/api/digest/route.ts` (preview mode until `RESEND_API_KEY` is set).

---

## 2026-04-23: Tier 3 — Automation + polish APPLIED

Executed from `plans/09-feature-roadmap.md` Tier 3. One migration, several app + docs additions.

### Migration

- `20260423124743_tier_3_cron_and_quality_snapshot` — enables `pg_cron` extension; creates `quality_snapshot (id, taken_at, metrics jsonb, findings jsonb)` with append-only RLS (UPDATE/DELETE revoked) and audit trigger; `populate_quality_snapshot()` SECURITY DEFINER function computing attribution %, writes/7d, SLA %, tag creation rate, and totals; schedules `quality-snapshot-nightly` (02:00 UTC) and `apply-followup-rules-nightly` (03:00 UTC) with `set_config('app.actor', 'cron:*', true)` so cron-driven writes are attributable; seeds an initial snapshot.

### Initial snapshot

```text
writes_7d: 217              attribution_pct_7d: 89.9
total_contacts: 107         followup_sla_pct: 11.1
total_interactions: 16      tag_creation_rate_7d: 3
total_organizations: 70     active_partnerships: 0
```

Findings: `H4_untagged_contacts: 49`, `H8_stale_active_contact: 9`, `H1_unattributed_writes_7d: 1`.

### Dashboard + API additions

- **`/dashboard/health`** — server-rendered page. Top: 9 metric cards (attribution, SLA, writes, tags/7d, totals) with warn-below/warn-above thresholds. Middle: hygiene findings accordion grouped by check_id, severity color-coded (`critical` / `warn` / `info`), up to 20 detail rows per check. Bottom: last 8 snapshots as a trend strip.
- **`/api/digest`** — POST route. Renders a markdown digest from `followups_due_this_week` with overdue + due-this-week sections. If `RESEND_API_KEY` is set, sends via Resend to `body.to` or the authed user. Otherwise returns preview mode with the rendered markdown so the rest of the chain (dashboard call button, Vercel Cron) can exercise without the key. Blocked on real Resend provisioning.

### Claude Code skills (project-level at `.claude/skills/`)

| Skill | Trigger | What it does |
|---|---|---|
| `/ingest` | unstructured text paste | classify pattern, call typed RPCs, surface warnings |
| `/follow-ups` | "what's due" | runs `apply_followup_rules()` then queries the view |
| `/find` | name/email/org query | `find_similar_contacts` with threshold guidance |
| `/sponsor-status` | org name | assembles org_network_summary + sponsor_history + warm-intro + recent interactions |
| `/digest` | "weekly report" | overdue + stale sponsors + lapsed + new contacts + pipeline deltas + new tags |
| `/undo` | "reverse last N writes" | reconstructs from `audit_log.row_before` with hard cap 20 |
| `/gmail-to-crm` | "ingest thread" | uses Gmail MCP (`search_threads`/`get_thread`/`label_thread`) + CRM RPCs; PII-aware (summaries not bodies); optional partnership stage-advance on "yes/confirmed" |

### Evals

`evals/` scaffolded per Lane D:

- `cases/` with **8 starter YAML cases** (email thread, meeting notes, CSV roster, LinkedIn, job change, ambiguity-no-email, email-case dedup, notes-append). Target per Lane D is ~25; 8 covers the core surface and can grow as real ingest patterns accumulate.
- `run.sh` — skeleton runner that captures `audit_log` shape deltas per case and writes JSONL to `runs/<ts>.jsonl`. Shape-diff scoring is stubbed until the corpus grows past ~15 cases. Flagged in the README.
- `README.md` — full design + case format + when to run.

### Tier 3 items not shipped (blocked or deliberate defer)

| Item | Reason |
|---|---|
| Actual Resend email send | `RESEND_API_KEY` not provisioned. Route returns preview mode until it is. |
| Gmail auto-ingest cron | Needs per-admin OAuth + decision on which threads to auto-ingest vs manually invoke `/gmail-to-crm`. Skill is enough for on-demand; autonomous polling is out of scope. |
| `/dashboard/digest` page | The `/digest` skill generates the same report on demand; a rendered dashboard page is low-marginal-value right now. Defer until daily ritual forms. |
| `proposals_sent` table | No active sponsor pipeline yet (0 partnerships). Build when a real proposal flow exists. |
| Full 25-case eval corpus | 8 starter cases in place; extend organically as real ingest surfaces edge cases. The runner is already wired so adding cases = adding YAML. |
| Weekly regression CI | Blocked on eval corpus maturity + a CI vehicle. Cheap to add once cases stabilize. |

### Hygiene debt surfaced this run

- 1 unattributed write in `audit_log` (last 7d) — likely a smoke-test residual. Worth grep-auditing once to confirm.
- 49 untagged contacts (46% of 107). Joey's call on whether to auto-tag or leave for manual curation.
- 9 stale-active contacts not touched in 180 days. Surface via `/follow-ups`.
