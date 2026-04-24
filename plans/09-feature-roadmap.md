# 09 — Feature Roadmap

**Date**: 2026-04-22
**Owner**: Joey
**Origin**: 5-lane parallel design swarm
**Goal**: take progsu-crm from "Claude follows CLAUDE.md conventions" (~85-90% reliability) to "Claude calls a typed API" (~98% reliability) — and layer on the intelligence features the alumni / sponsor / partnership use case actually needs.

This doc is a **scope + decision document**. It replaces the "what's next" ambiguity in `plans/04-action-items.md` with a concrete tiered rollout.

---

## TL;DR

- **Tier 1** (~3 days) — Reliability foundation. Typed RPC surface, fuzzy entity resolution, tag/org normalization, validation constraints, CLAUDE.md rewrite. Moves Claude from freeform SQL to a typed API. This is the "call an AI API" experience you asked for.
- **Tier 2** (~5 days) — Intelligence layer. `organizations`, `partnerships`, `contact_relationships`, `alumni_profile`, derived relationship signals, warm-intro traversal, follow-up cadence rules. Enables "who's our warmest path to Stripe?" and "sponsors going dark" instantly.
- **Tier 3** (~3-5 days) — Automation + operator polish. Gmail MCP integration, weekly /health dashboard, eval corpus, daily digest, `/undo` + slash commands.
- **Tier 4** — Deferred until proven pain. Campaigns, calendar integration, proposal tracking, materialized views, Slack notifications.

Five decisions at the bottom of this doc determine whether we start Tier 1 this week, whether we promote organizations to a full table, and which intelligence features land in Tier 2 vs Tier 3.

---

## Where we are today

- Schema: 8 public tables, RLS-authenticated, audit_log live, attribution working via `auth.uid()` + `SET LOCAL app.actor`.
- CLAUDE.md is 430 lines of conventions + raw-SQL examples. Claude constructs upsert SQL hand-rolled per the playbook.
- Fragile points: tag taxonomy drift, organization variants (Google vs Google Inc.), no fuzzy match, no entity resolution, no format validation, no reliable follow-up surfacing, no warm-intro query.
- Result: 85-90% Claude-driven accuracy. The last 10% is where the playbook breaks down — inconsistent tags, dup contacts, email typos landing in prod, sponsors going dark, alumni context lost.

---

## Where we're going

> **Claude writes through typed Postgres functions, not freeform SQL.** Every MCP write returns a standard `rpc_result = (action, entity jsonb, warnings text[])`. Typos, unknown tags, duplicate candidates, and format issues are surfaced in `warnings[]` *during* the write. Claude can narrate what happened without re-querying. The playbook shrinks from 430 lines to ~120.

Plus: the schema gains the tables needed for the intelligence queries the business actually runs on — "warmest path to Company X," "sponsors going dark," "alumni at target companies."

---

## Lane summaries

Each lane was a parallel design agent. Full output is captured in the appendix; key decisions summarized here.

### Lane A — Typed RPC surface (reliability foundation)

Design a small set of idempotent Postgres functions as the MCP-callable API.

- **Standard return type**: `rpc_result(action text, entity jsonb, warnings text[])`. Every RPC returns this shape. Claude parses `warnings[]` to know what needs review ("new_tag_created:X", "phone_unparseable:Y").
- **8 RPCs**: `ingest_contact`, `log_interaction`, `link_to_event`, `unlink_event_contact`, `add_note`, `set_followup`, `tag_contact`, `find_similar_contacts`.
- **Normalization helpers**: `util_normalize_email`, `util_normalize_phone` (E.164), `util_title_case`, `normalize_org`.
- **Fuzzy match**: `find_similar_contacts` via pg_trgm + GIN indexes on email/first/last/org. Thresholds: ≥0.80 = same person (merge), 0.50–0.79 = probably same (confirm), 0.30–0.49 = candidate (surface if email missing).
- **Tag policy**: auto-create unknown tags with `is_core=false`, emit warning, review weekly. Reject-mode opt-in per-call.
- **Validation**: CHECK constraints on email regex, phone E.164, linkedin_url pattern. Added `NOT VALID` then validated after cleanup scan.
- **Organizations**: Lane A prefers generated column (`organization_canonical`). See cross-lane conflict below.
- **Errors**: SQLSTATE-classified exceptions (`P0002`, `23514`, `22023`) so MCP surfaces them as real errors, not silent.

### Lane B — Relationship graph + intelligence

Design the network schema + queries to answer the business questions.

- **`organizations` table** (new): `id, name, domain UNIQUE, aliases text[], kind, target_tier, notes`. Domain-based dedup. `target_tier ∈ (dream, target, opportunistic, none)` — drives "dream sponsors we haven't contacted" queries.
- **`contact_relationships` table** (new): directed edges `(from_contact_id, to_contact_id, type, strength 1–5, context, established_at)`. Types: referred, introduced_us_to, classmate, coworker, manager, mentor_of, friend.
- **`alumni_profile` table** (new): sparse, keyed by contact_id. `class_year, major, progsu_roles text[]`. Avoids polluting `contacts` with 15+ nullables.
- **`partnerships` table** (new): org-keyed pipeline. `organization_id, primary_contact_id, event_id, cycle, stage, value, tier, stage_changed_at, owner, next_step`. Stages: `prospect → qualified → pitched → negotiating → committed → active → fulfilled` with lateral `declined` / `lapsed`. `event_contacts` remains the post-commit roster record; `partnerships` is the in-flight pipeline.
- **`v_contact_signals` view**: computed `last_interaction_at, interactions_90d, positive_1y, relationship_score` (0-100, weighted recency/frequency/sentiment). Promote to materialized view only past 30K contacts.
- **Warm-intro traversal**: 2-hop recursive CTE from "us" (tag=Current Board) to target org. Ships as `find_warm_intros(target_org_id, max_hops)` RPC.
- **7 canonical queries**: who works at X, alumni at target companies, lapsed sponsors, warmest intros to Y, full sponsor history, current engagement ranking, helpful alumni at targets.
- **Read RPCs**: `find_warm_intros`, `alumni_at_company`, `sponsor_history`, `engagement_ranking`, `lapsed_sponsors`, `org_network_summary`.

### Lane C — Outreach workflow + automation

Make follow-ups reliable and sponsor pipelines trackable.

- **`followup_rules` table**: `(tag, status, stale_after_days, priority)` — nightly pg_cron job sets `next_followup_at` on contacts matching any rule where it's NULL. Manual overrides never stomped.
- **`followups_due_this_week` view**: surfaces what needs action, with owner, last_interaction_at, tags.
- **Partnership pipeline**: agrees with Lane B's `partnerships` table. Trigger on `stage → committed` auto-creates `event_contacts` row. Campaigns reuse `segments`, don't build parallel segment world.
- **Weekly digest**: nightly pg_cron writes to `digests` table; `/dashboard/digest` page auto-renders. Optional 8am email to owner.
- **Templates**: external (Google Docs / Drive MCP). Only schema glue is `proposals_sent(contact_id, event_id, gdoc_url, tier_offered, value_offered, sent_at, sent_by)`.
- **Integration rank**: **Gmail MCP is #1 ROI** — auto-ingest replies into `interactions`, keyword-advance partnership stages, flag bounces. Calendar is #2. Slack: skip.
- **Notifications**: single channel. Daily 8am email digest per owner via Resend cron. Dashboard badge is free from SQL.

### Lane D — Evals + observability

Catch quality regressions before they land; surface data hygiene continuously.

- **Eval corpus**: `evals/cases/*.yaml`, 25 cases covering email threads, meeting notes, sponsor roster CSV, LinkedIn screenshot, job-change updates, ambiguity-should-refuse cases, dedup, notes-not-overwritten.
- **Runner**: semi-automated shape-diff on a nightly preview branch. Runs `claude --print` on each case, diffs resulting audit_log from expected shape (counts + types, not exact values), human reviews deltas weekly.
- **8 hygiene queries** bundled as `public.hygiene_findings` view, refreshed nightly: unattributed writes, dup candidates (pg_trgm 0.75+), tags<2 uses, untagged contacts, orphaned event_contacts, interactions on churned contacts, placeholder values, stale-active contacts.
- **6 weekly metrics**: attribution_pct, dup_candidate_count, tag_creation_rate, untagged_contact_pct, followup_sla_pct, eval_pass_pct.
- **Regression thresholds** per metric (e.g. attribution_pct drop >5pp = alert).
- **Surfacing**: `quality_snapshot` table written nightly by pg_cron, `/health` page renders latest + 8-week sparklines.
- **Ownership**: Monday 10am 15-min review by Joey. Regression fires a labeled GitHub issue.

### Lane E — Claude ergonomics

Make operating the CRM feel like using an AI API, not pair-programming SQL.

- **Slash commands (top 3)**: `/ingest <paste>`, `/follow-ups [window|owner]`, `/find <query>`. Supporting: `/sponsor-status`, `/link-to-event`, `/digest`, `/undo`, `/confirm`.
- **Ingest dispatch**: heuristic pattern table (email thread, CSV, LinkedIn, meeting notes, shorthand update) with LLM fallback for ambiguity. Confidence <0.8 → Claude asks, doesn't guess.
- **Ambiguity protocols**: numbered candidate lists ("1/2/3/new"), explicit rename-vs-collision choice on email match with name-differ, trigram neighbors for near-tag, echo-what-parsed for vague input.
- **Error recovery**: never retry RPC failures silently. Surface `error.code + hint`, propose a fix, wait. MCP timeout >30s → report + offer `/retry`.
- **Undo**: `/undo N` reads last N writes from `audit_log` where actor matches, user picks which to reverse, `row_before` jsonb reconstructs the prior state via `crm.restore_row(table, pk, row_before)`. Hard cap 20.
- **Output format**: one-line status + indented detail. Dry-runs prefix `[preview]`, require `/confirm`.
- **CLAUDE.md rewrite**: ~120 lines. Remove all raw-SQL examples (now typed RPCs). Keep tag canon, dispatch table, ambiguity protocols, conventions. Move schema deep-dive to `docs/schema.md`.

---

## Cross-lane tensions resolved

### 1. Organizations: generated column (A) vs full table (B)?

- **Lane A**: don't add table; use `normalize_org()` + a generated column `organization_canonical`. Cheap, clean, no FK juggling per ingest.
- **Lane B**: add full `organizations` table with domain/aliases/target_tier/kind. Required for "dream-tier sponsors we haven't contacted" queries and domain-based dedup.

**Resolution — both, phased**:

- **Tier 1**: Lane A's `normalize_org()` + `organization_canonical` generated column. Ships in the reliability pass. Fixes the worst of the drift.
- **Tier 2**: Promote to Lane B's full `organizations` table. Keep `contacts.organization text` as the write-side source of truth. A trigger resolves `contacts.organization_id` from text via `normalize_org` + alias lookup (auto-create org row if unknown). Claude's ingest path stays simple; the intelligence queries get the canonical table they need.

**Rationale**: Lane A is right that FK-juggling per ingest is friction; Lane B is right that `target_tier` and domain dedup can't live on a generated column. The trigger-based resolution gives both.

### 2. Partnerships: org-keyed (B) vs contact-keyed (C)?

- **Lane B**: keyed on `organization_id`, with `primary_contact_id` pointer.
- **Lane C**: keyed on `contact_id`.

**Resolution — org-keyed (Lane B)**. Sponsorship is at the org level. If Nina leaves Mercedes, we keep the Mercedes partnership; we just swap `primary_contact_id`. A contact-keyed partnership would become orphaned or misleading. This matches the mental model ("Mercedes sponsored us," not "Nina Sadler sponsored us").

### 3. `event_contacts` vs `partnerships` — who owns sponsorship data?

Both tables have sponsorship fields today. Keep:

- **`partnerships`**: in-flight pipeline (prospect → negotiating → committed).
- **`event_contacts`**: post-commit roster (the settled record, sponsorship tier/value at the event).

**Rule**: on `partnerships.stage → committed`, a trigger inserts the corresponding `event_contacts` row (if `event_id` is set). Canonical source for a specific Hacklanta 2027 Mercedes sponsorship is `event_contacts`; canonical source for "Mercedes current pipeline status" is the latest `partnerships` row for `(org=Mercedes, cycle='hacklanta-2027')`.

### 4. Digest: manual slash command (E) vs pg_cron daily email (C)?

Both ship. **Dashboard /health page + /dashboard/digest**: always current, zero-friction. **Daily 8am email per owner**: the nag that prevents sponsors going dark. `/digest` slash command: optional, not critical — skip until requested.

### 5. Campaigns table (C) — Tier 1 or later?

Lane C ships it cheap (reuses segments). But campaigns aren't blocking Tier 1 reliability or Tier 2 intelligence. **Resolution**: Tier 3. Ship when you're actually running Hacklanta 2027 outreach and feel the pain of tracking it manually.

### 6. Gmail integration (C) — Tier 2 or Tier 3?

Lane C ranks it highest ROI. But it depends on:

- RPCs (Tier 1) so auto-extracted contacts can be written safely.
- `partnerships` (Tier 2) so replies can advance pipeline stages.
- OAuth + Gmail MCP config.

**Resolution**: Tier 3, first feature in that tier. Gets maximum leverage after Tier 1/2 foundation lands.

### 7. Eval corpus (D) — now or when second admin joins?

Split them:

- Hygiene queries (Lane D #3) are cheap, ship them in Tier 1.
- Formal yaml eval corpus + shape-diff runner: Tier 3. It's designed for "detect regressions as admins / models change." Joey is solo today; hygiene queries are sufficient until second admin.

---

## Phased rollout

### Tier 1 — Reliability foundation (target: ~3 days)

Goal: **Claude writes through a typed API, not freeform SQL.**

SQL / schema:

- [ ] Deploy Lane A's 8 RPCs + `rpc_result` type + util helpers. Full DDL in Appendix A.
- [ ] Add pg_trgm extension + GIN indexes on contacts(email, first_name, last_name, organization).
- [ ] Add `tags.is_core boolean NOT NULL DEFAULT false`. Mark the 12 core tags as `is_core=true`.
- [ ] Add `contacts.organization_canonical` generated column + `normalize_org()`.
- [ ] Run pre-scan for CHECK-constraint violators on email / phone / linkedin_url.
- [ ] Add `NOT VALID` CHECK constraints; fix violators; `VALIDATE`.
- [ ] Add `citext` extension; convert `contacts.email` to `citext` (existing UNIQUE stays).
- [ ] Bundle Lane D's 8 hygiene SQL queries as `public.hygiene_findings` view.

Code / docs:

- [ ] Rewrite CLAUDE.md to ~120 lines per Lane E's skeleton. Move deep schema reference to `docs/schema.md`.
- [ ] Add top-of-CLAUDE.md "RPC catalog" section listing all 8 functions + signatures + when to use.
- [ ] Add dispatch-pattern heuristic table (Lane E §2) to CLAUDE.md.
- [ ] Update `plans/07-canon.md` to say CLAUDE.md is the RPC operator playbook, not the SQL cookbook.

Verification:

- [ ] Smoke test every RPC via MCP. One insert, one update, one tag, one note, one follow-up, one event link, one find_similar.
- [ ] Confirm audit_log rows show the call stack correctly.
- [ ] Re-run `npm run build`.

Success: you paste a typical unstructured input, Claude runs 2-3 RPCs, the response includes warnings[] for any judgment-required items (new tags, unparseable phones, fuzzy org matches). No freeform SQL in the transcript.

### Tier 2 — Intelligence layer (target: ~5 days)

Goal: **answer the business questions instantly.**

Schema (Lane B):

- [ ] Create `organizations` table. Backfill from existing `contacts.organization` via `normalize_org`.
- [ ] Add `contacts.organization_id` FK. Trigger: on insert/update of `contacts.organization`, resolve `organization_id` via `normalize_org` + alias lookup; auto-create org row if missing. (This preserves Lane A's ergonomic principle — Claude writes text, canonical lookup happens in DB.)
- [ ] Create `contact_relationships` table. No backfill — edges are manually added or inferred from `contacts.referred_by` where possible.
- [ ] Create `alumni_profile` table. Thin; populated on demand.
- [ ] Create `partnerships` table. Trigger: on `stage → committed`, create corresponding `event_contacts` row.
- [ ] Create `v_contact_signals` view. Do NOT materialize yet.

SQL / RPCs (Lane B):

- [ ] Ship 6 read RPCs: `find_warm_intros`, `alumni_at_company`, `sponsor_history`, `engagement_ranking`, `lapsed_sponsors`, `org_network_summary`.
- [ ] Ship all 7 canonical queries as documented queries (they become the examples in `docs/queries.md`).

Outreach (Lane C):

- [ ] Create `followup_rules` table + seed with the 6 rules in Lane C.
- [ ] pg_cron nightly: `apply_followup_rules()` function.
- [ ] `followups_due_this_week` view.
- [ ] `/dashboard/follow-ups` page rendering the view.

Claude ergonomics (Lane E):

- [ ] `/find` and `/follow-ups` custom commands wired up.
- [ ] Ambiguity protocols documented in CLAUDE.md.

Success: Joey pastes a Mercedes recruiter email and Claude shows "Nina Sadler works at Mercedes, warm intro to recruiting possible via Carter Tierney (2-hop, strength 3). Our last Mercedes partnership was $15K at Hacklanta 2026; no 2027 pipeline row yet." In a single turn.

### Tier 3 — Automation + polish (target: ~3-5 days)

Goal: **less manual typing, more automated quality signals.**

Integrations:

- [ ] Gmail MCP integration (Lane C ranks #1 ROI):
  - Auto-ingest replies into `interactions`.
  - Advance `partnerships.stage` on keyword match.
  - Flag bounces as negative interactions.
- [ ] Proposals_sent table + Google Drive MCP for tracking sent proposals.

Observability (Lane D):

- [ ] `quality_snapshot` table written nightly by pg_cron.
- [ ] `/health` dashboard page with 8-week sparklines.
- [ ] `evals/cases/*.yaml` — 25-case starting corpus.
- [ ] `evals/run.sh` — semi-automated shape-diff runner.
- [ ] Weekly regression check via cron.

Automation (Lane C):

- [ ] Nightly `digests` table writes via pg_cron.
- [ ] `/dashboard/digest` page.
- [ ] Daily 8am email digest per owner (Resend).

Ergonomics (Lane E):

- [ ] `/undo` command leveraging `audit_log.row_before`.
- [ ] `/ingest` with preview + `/confirm` flow.
- [ ] `/sponsor-status`, `/link-to-event`, `/digest` commands.

Success: admin opens dashboard on Monday, sees digest page with overdue follow-ups + stale sponsors + pipeline deltas. Gmail replies auto-land in `interactions` without manual logging. Undo works.

### Tier 4 — Deferred until real pain

- Campaigns table + campaign_touches (Lane C).
- Google Calendar integration (Lane C).
- Materialized `v_contact_signals` + nightly refresh (Lane B; only past ~30K contacts).
- Slack notifications (Lane C — explicitly rejected without reopening).
- Template editor UI (Lane C — Google Docs stays the storage).
- Full organizations table *migration* (only if business-level analysis matures beyond what the generated column + partnerships table can answer).

---

## Decisions Joey needs to make

**D1. Tier 1 scope + go/no-go?**
My recommendation: **yes, start this week.** ~3 days to ship. Highest-leverage move available. Everything else builds on it.

**D2. Organizations: generated column in Tier 1, promote to table in Tier 2?**
My recommendation: **yes.** Phased approach resolves the A-vs-B conflict cleanly. Minimal Tier 1 disruption; full intelligence by Tier 2.

**D3. Partnerships table: org-keyed?**
My recommendation: **yes, org-keyed (Lane B)**. Matches the business reality. If you disagree, we should talk before I touch the schema.

**D4. Gmail MCP — land in Tier 3?**
My recommendation: **yes, first feature in Tier 3.** Biggest ROI but blocked on Tier 1/2 foundation. Premature in Tier 1.

**D5. Eval corpus — ship in Tier 3 (when second admin joins)?**
My recommendation: **yes.** Hygiene queries (Tier 1) cover you as a solo operator. Formal evals start mattering when a second admin joins and you need regression signals independent of you manually reviewing every ingest.

**D6. CLAUDE.md rewrite scope — full rewrite vs patch?**
My recommendation: **full rewrite** to Lane E's 120-line skeleton. The current 430-line file will rot once RPCs exist; a lean version that documents the RPC catalog + dispatch + conventions is much more maintainable.

**D7. Which Tier 2 features are must-have vs nice-to-have?**
Must-have (block admin #2 rollout): `partnerships` + `organizations` resolution + `find_warm_intros` + `lapsed_sponsors` + follow-up cadence rules.
Nice-to-have (can slip to Tier 3): `alumni_profile`, `contact_relationships`, `v_contact_signals` view.
My recommendation: **ship all of Tier 2 in order.** The relationship_score view is genuinely useful for engagement ranking; deferring it trades a week for not much ROI savings.

---

## Impact on scope

If you approve this roadmap as-is:

- **Admin #2 onboarding moves from `plans/04-action-items.md` "P0 blockers" to "after Tier 2"**. Rationale: the playbook will be the typed RPCs (by then), attribution already works, and `find_warm_intros` / `lapsed_sponsors` are the features that justify having a second admin (someone to actually work the pipeline alongside you). Inviting before Tier 2 means they'll hand-roll SQL per the old CLAUDE.md — regressing to 85-90% reliability.

- **`plans/02-onboarding.md` needs a small update**: the "supervised first write" should exercise RPCs, not raw SQL; and the playbook-internalization step points at the new lean CLAUDE.md.

- **`plans/06-deferred.md` needs housekeeping**: the "in-app AI copilot" deferral stands, but "scheduled Claude jobs" and "eval corpus" both move from deferred to Tier 3 concrete items.

---

## Appendix A — Tier 1 DDL (ready to apply)

Full Lane A DDL. Apply in a single `audit_log_v3` style migration (or split by function). Key excerpt showing the pattern:

```sql
-- Common return contract (shipped once, reused by all RPCs)
CREATE TYPE public.rpc_result AS (
  action   text,          -- 'created' | 'updated' | 'noop' | 'linked' | 'unlinked' | 'appended'
  entity   jsonb,
  warnings text[]
);

-- Example: the atomic workhorse. 80% of MCP traffic goes here.
CREATE OR REPLACE FUNCTION public.ingest_contact(
  p_email text, p_first_name text DEFAULT NULL, p_last_name text DEFAULT NULL,
  p_phone text DEFAULT NULL, p_organization text DEFAULT NULL, p_role text DEFAULT NULL,
  p_source text DEFAULT NULL, p_linkedin_url text DEFAULT NULL, p_note text DEFAULT NULL,
  p_tags text[] DEFAULT '{}', p_owner text DEFAULT NULL, p_status text DEFAULT NULL,
  p_referred_by text DEFAULT NULL, p_unknown_tag_policy text DEFAULT 'create'
) RETURNS public.rpc_result ...
```

Full DDL for all 8 RPCs + 3 helpers + extensions + indexes + constraints is ~400 lines. Captured verbatim in the Lane A agent transcript at `/private/tmp/claude-501/-Users-joey-Developer-progsu-crm/10904a56-ccc2-48bc-8006-631f4a1048ba/tasks/a9807fe6f481f63fd.output` (run `cat` on it when implementing). Alternatively, I can break it into a migration file `20260422<time>_rpc_surface_v1.sql` when you approve D1.

## Appendix B — Tier 2 schema (from Lane B)

```text
organizations(id, name, domain UNIQUE, aliases text[], kind, target_tier, notes)
contact_relationships(from_contact_id, to_contact_id, type, strength, context, established_at)
alumni_profile(contact_id PK, class_year, major, progsu_roles text[], graduated, notes)
partnerships(id, organization_id, primary_contact_id, event_id,
             cycle, stage, value, tier, stage_changed_at, owner, next_step, next_followup_at)
v_contact_signals  (view: last_interaction_at, interactions_90d, relationship_score)
```

Plus 6 read RPCs: `find_warm_intros`, `alumni_at_company`, `sponsor_history`, `engagement_ranking`, `lapsed_sponsors`, `org_network_summary`.

Full DDL in Lane B agent transcript at `/private/tmp/claude-501/-Users-joey-Developer-progsu-crm/10904a56-ccc2-48bc-8006-631f4a1048ba/tasks/a2cc0a0fa2aafb375.output`.

## Appendix C — Tier 2 outreach schema (from Lane C)

```text
followup_rules(tag, status, stale_after_days, priority)
followups_due_this_week  (view)
partnerships           (shared with Lane B — same table)
campaigns              (TIER 3 — deferred)
campaign_touches       (TIER 3 — deferred)
proposals_sent         (TIER 3 — deferred)
digests                (TIER 3 — deferred)
```

Full DDL in Lane C transcript at `/private/tmp/claude-501/-Users-joey-Developer-progsu-crm/10904a56-ccc2-48bc-8006-631f4a1048ba/tasks/a9937f201d897aa1b.output`.

## Appendix D — Tier 1 hygiene queries (from Lane D)

```sql
-- H1 unattributed writes, H2 dup candidates (pg_trgm 0.75+),
-- H3 tags < 2 uses, H4 contacts with zero tags, H5 orphaned event_contacts,
-- H6 interactions on churned contacts, H7 placeholder values, H8 stale-active contacts
```

All 8 SQL queries in Lane D transcript at `/private/tmp/claude-501/-Users-joey-Developer-progsu-crm/10904a56-ccc2-48bc-8006-631f4a1048ba/tasks/a6b1fcb4e881e02c6.output`. Bundle as `public.hygiene_findings` view in Tier 1.

## Appendix E — Ergonomics checklist (from Lane E)

Slash commands, dispatch table, ambiguity protocols, error recovery rules, undo design, output format, CLAUDE.md rewrite skeleton. Captured in Lane E transcript at `/private/tmp/claude-501/-Users-joey-Developer-progsu-crm/10904a56-ccc2-48bc-8006-631f4a1048ba/tasks/adfc3b23ba9437061.output`.

---

## Revision log

- **2026-04-22** — Initial roadmap synthesized from 5-lane parallel design swarm. Cross-lane tensions resolved. Phased rollout proposed. Seven decisions flagged for Joey.
