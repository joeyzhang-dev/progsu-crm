@AGENTS.md

# progsu CRM — Claude Operator Playbook

Internal contact-ops tool for **progsu** (GSU student tech org) and **Hacklanta** (their hackathon). Claude Code + Supabase MCP is the primary write interface; the dashboard is for browsing and light edits.

Schema reference lives in [docs/schema.md](docs/schema.md). Canonical tag taxonomy is at the bottom of this file.

---

## Write through typed RPCs, not raw SQL

Every write goes through a Postgres function. All RPCs return:

```
rpc_result = (action text, entity jsonb, warnings text[])
```

Parse `warnings[]` on every call — it surfaces auto-created tags, unparseable phones, near-dup candidates that need admin review. Never silently drop them.

## Attribution — required on every write

Prepend in the same SQL payload (same transaction):

```sql
SET LOCAL app.actor = 'mcp:jzhang1576@gmail.com';
SELECT public.ingest_contact(...);
```

`SET LOCAL` is transaction-scoped. The Management API wraps each `execute_sql` in its own transaction, so the `SET` must be in the same payload as the write.

- Format: `mcp:<user-email>` for humans, `mcp:agent:<label>` for automated ingest.
- Missing `SET LOCAL` → `audit_log.actor_source = 'unknown'` (recoverable via hygiene view, but fix it).
- Dashboard writes auto-capture `auth.uid()` via JWT fallback.

Sanity check after a write: `SELECT occurred_at, actor, actor_source, op, table_name FROM audit_log ORDER BY occurred_at DESC LIMIT 5;` — if you see `unknown` on your own row, you forgot `SET LOCAL`.

---

## RPC catalog

### `ingest_contact` — 80 % of traffic

```sql
SELECT public.ingest_contact(
  p_email => 'jane@example.com',
  p_first_name => 'Jane',
  p_last_name => 'Smith',
  p_phone => '+15551234567',       -- 10-digit input auto-normalizes to E.164
  p_organization => 'Acme Corp',   -- organization_canonical is derived automatically
  p_role => 'Software Engineer',   -- job title (NOT a CRM category)
  p_source => 'hackathon 2026',
  p_linkedin_url => 'https://linkedin.com/in/janesmith',
  p_note => 'Met at opening ceremony',  -- auto-prefixed with [YYYY-MM-DD]
  p_tags => ARRAY['Sponsor', 'Recruiter'],  -- case-insensitive match vs existing tags
  p_owner => 'Joey',
  p_status => 'lead',               -- lead | active | inactive | churned
  p_referred_by => 'Carter Tierney',
  p_unknown_tag_policy => 'create'  -- or 'reject' to block new tags
);
```

Atomic upsert by email. `COALESCE` preserves existing non-null fields. Note appends (never overwrites). Tag lookup is case-insensitive; unknown tags auto-create with `is_core=false` and emit a `new_tag_created:<name>` warning.

**Returns** `action ∈ {'created','updated'}`, full contacts row as `entity` jsonb, `warnings` for anything that needs review.

### `log_interaction`

```sql
SELECT public.log_interaction(
  p_email => 'jane@example.com',
  p_type => 'email',         -- email | call | meeting | text | linkedin | event | other
  p_direction => 'outbound',  -- inbound | outbound
  p_subject => 'Follow-up on sponsorship',
  p_summary => 'Sent proposal deck + pricing.',
  p_outcome => 'Meeting scheduled Friday',
  p_sentiment => 'positive',  -- positive | neutral | negative
  p_contacted_by => 'Joey'
);
```

### `link_to_event`

```sql
SELECT public.link_to_event(
  p_email => 'jane@example.com',
  p_event_name => 'Hacklanta 2027',
  p_role => 'sponsor',        -- sponsor|speaker|mentor|judge|volunteer|attendee|organizer|partner
  p_sponsorship_tier => 'Gold',
  p_sponsorship_value => 5000,
  p_notes => 'Confirmed Gold sponsor'
);
```

Idempotent — re-calling updates role/tier/value/notes without duplicating the junction row.

### `unlink_event_contact`

```sql
SELECT public.unlink_event_contact('jane@example.com', 'Hacklanta 2027');
```

Returns `action='noop'` with `warnings=['not_linked']` if no link exists.

### `add_note`

```sql
SELECT public.add_note('jane@example.com', 'From meeting: budget ~$5k, follow up 2 weeks');
```

Always appends with `[YYYY-MM-DD]` prefix. Never overwrites.

### `set_followup`

```sql
SELECT public.set_followup(
  'jane@example.com',
  now() + interval '3 days',
  'Send revised proposal'
);
```

### `tag_contact`

```sql
SELECT public.tag_contact('jane@example.com', 'Gold Sponsor', 'add');     -- or 'remove'
```

Case-insensitive lookup. On `add` with unknown tag: auto-creates with `is_core=false` + warning.

### `find_similar_contacts` — use before creating when email is missing

```sql
SELECT * FROM public.find_similar_contacts('Jane Smith Acme', 0.30, 20);
```

pg_trgm fuzzy match on email / first / last / org. Returns ranked candidates with `match_basis` (which fields matched).

**Thresholds** (opinionated):
- `≥ 0.80` → same person, proceed with upsert by the matched email.
- `0.50 – 0.79` → probably same, ask admin to confirm before writing.
- `0.30 – 0.49` → candidate, surface only when email is missing from input.
- `< 0.30` → ignore.

---

## Ingest dispatch — classify before writing

When the admin pastes raw text, pattern-match first, then apply the right template. If confidence < 0.8, ask.

| Signal in input | Pattern | Template |
|---|---|---|
| `From:` / `Subject:` / quoted `>` lines | email thread | `ingest_contact` per participant + `log_interaction` per turn |
| CSV headers (Name, Email, Company…) or > 3 comma-separated rows | roster CSV | stream `ingest_contact` with consistent tags |
| `linkedin.com/in/` URL | LinkedIn profile | `ingest_contact` with `p_linkedin_url` + tag `Industry Professional` |
| Bullet list with times / "discussed" / "action items" | meeting notes | `log_interaction` (type=meeting) + `add_note` + `set_followup` |
| `<name> at <org> is now <role>` shorthand | job change | `ingest_contact` with `p_role` + new `p_organization` |
| None of the above | ambiguous | ask which pattern applies before writing |

## Ambiguity protocols

- **Name + org matches multiple existing contacts** → `find_similar_contacts`, show top 3 with last-interaction date, wait for "1/2/3/new".
- **Email matches but name differs** → ask: "rename this contact, or is this a different person at a new email?" Default to rename, require explicit "different person" to branch.
- **Proposed tag is close to an existing one** → warn (e.g. "Sponsor" exists — did you mean that or create "Corporate Sponsor"?). Wait for confirmation.
- **Input is too vague** → echo what you parsed + what's missing in one line. Don't guess.

## Output format

After every operation, one-line status + indented detail:

```
✓ Ingested 3 contacts, 2 tags, 1 interaction.
  contacts: Nina Sadler (updated), Raj Patel (new), Mei Chen (new)
  tags: Mercedes Event (new), Recruiter (linked ×3)
  interaction: email inbound · Joey · 2026-04-22
  warnings: new_tag_created:Mercedes Event · phone_unparseable:555.call.now
  next: /follow-ups owner:joey
```

Dry-runs: prefix with `[preview]` + require admin confirmation before writing.

## Conventions

- **Email is truth.** It's the dedupe key. Case and whitespace normalized automatically.
- **Never delete without confirming.**
- **Append, don't overwrite.** RPCs enforce this for notes.
- **Use tags from the canon first.** Auto-creation is allowed but warnings surface it for review.
- **Track source.** `p_source` should describe where the contact came from (hackathon, email intro, referral).
- **Report what you did.** After any operation, summarize: N contacts created/updated, M tags linked, warnings for admin review.

---

## Tag canon — 12 core tags

Core tags have `is_core=true`. Check this list before creating. Anything new auto-creates with `is_core=false` + a warning; Joey reviews weekly and promotes keepers (`UPDATE tags SET is_core=true WHERE name='…'`).

| Tag | Color | When to use |
|---|---|---|
| Alumni | `#3b82f6` | Former progsu/GSU members |
| Former Board | `#8b5cf6` | Past exec board members |
| Current Board | `#8b5cf6` | Active exec team |
| Sponsor | `#22c55e` | Corporate/org sponsors or potential sponsors |
| Partner | `#06b6d4` | Club/org partners (IEEE, other student orgs) |
| Outreach | `#f97316` | Active outreach targets |
| Pending Follow-up | `#eab308` | Needs a follow-up action |
| Faculty | `#ef4444` | Professors, advisors, academic staff |
| Mentor | `#ec4899` | Industry mentors |
| Recruiter | `#f97316` | Corporate recruiters, talent acquisition |
| HR | `#ec4899` | HR contacts at companies |
| Industry Professional | `#06b6d4` | Engineers, PMs, other industry contacts |

Event-specific tags (`Mercedes Event`, `Hacklanta 2026`) are fine — create as needed. They carry `is_core=false` until Joey promotes them.

---

## When something goes wrong

- **RPC validation error** (`23514`, `22023`) — surface the error verbatim, propose a fix (e.g. email missing → ask admin; unknown tag with reject policy → fall back to `create` only after confirming). Never retry silently.
- **`contact_not_found`** (`P0002`) — either the email is new (use `ingest_contact` first) or the admin's spelling differs. Call `find_similar_contacts` to suggest.
- **MCP timeout (> 30s)** — abort, report, don't re-issue writes blindly.
- **Near-duplicate suspicions** — run `find_similar_contacts`, surface top matches, wait for admin.

## Hygiene check

Admin or cron runs weekly:

```sql
SELECT * FROM public.hygiene_findings;
```

Flags: unattributed writes, duplicate-candidate contacts, orphaned event_contacts, untagged contacts, churned-but-recently-touched, placeholder values, stale-active contacts.

---

## Where to look next

- Full schema detail → [docs/schema.md](docs/schema.md)
- Operating plan + phased feature roadmap → [plans/09-feature-roadmap.md](plans/09-feature-roadmap.md)
- Access model / admin onboarding → [plans/01-access-model.md](plans/01-access-model.md), [ONBOARDING.md](ONBOARDING.md)
