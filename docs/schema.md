# progsu CRM — Schema Reference

Source of truth for column-level detail. Migrations in [`supabase/migrations/`](../supabase/migrations/) are authoritative; this doc reflects them for human readability.

## Tables (`public` schema)

All tables have RLS enabled with `"Authenticated full access"` policies (app-layer auth is enforced via `ALLOWED_EMAILS` in middleware — see [plans/01-access-model.md](../plans/01-access-model.md)).

### `contacts`

Core table. **`email` is the dedupe key** (unique).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK, `gen_random_uuid()` default |
| `first_name` | text | Nullable |
| `last_name` | text | Nullable |
| `email` | text | UNIQUE. CHECK: valid format. Normalized lower+trim by `util_normalize_email` at RPC entry |
| `phone` | text | CHECK: E.164 `^\+[1-9]\d{6,14}$` (NOT VALID — existing rows grandfathered). Normalized by `util_normalize_phone` at RPC entry |
| `organization` | text | Indexed |
| `organization_canonical` | text | GENERATED from `normalize_org(organization)`; indexed. Use for company rollups |
| `role` | text | Professional **job title**, e.g. "Software Engineer". NOT a CRM category — use tags / `event_contacts.role` for that |
| `source` | text | Provenance: "hackathon 2026", "email intro", "linkedin" |
| `notes` | text | Append-only via RPCs with `[YYYY-MM-DD]` prefix |
| `email_subscribed` | boolean | Default `true` |
| `sms_subscribed` | boolean | Default `true` |
| `email_unsubscribed_at` | timestamptz | |
| `sms_unsubscribed_at` | timestamptz | |
| `owner` | text | Admin who "owns" this relationship |
| `status` | text | CHECK: `lead | active | inactive | churned` |
| `linkedin_url` | text | CHECK: LinkedIn URL pattern (NOT VALID) |
| `next_followup_at` | timestamptz | |
| `next_step` | text | |
| `referred_by` | text | Plain text name |
| `created_by` | uuid | FK → `auth.users(id)`. Populated by dashboard forms via `auth.getUser()` |
| `created_at` | timestamptz | Default `now()` |
| `updated_at` | timestamptz | Auto-updated via `handle_updated_at()` trigger |

Indexes: `email` (unique), `phone`, `organization`, `organization_canonical`, + GIN trigram on `lower(email)`, `lower(first_name)`, `lower(last_name)`, `lower(organization)`.

### `tags`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | UNIQUE (case-sensitive; RPCs match case-insensitively) |
| `color` | text | Hex, e.g. `#3b82f6` |
| `is_core` | boolean | `true` = canonical taxonomy (12 seeded); `false` = auto-created or user-added, review weekly |
| `created_at` | timestamptz | |

Canonical core tags (seeded): Alumni, Former Board, Current Board, Sponsor, Partner, Outreach, Pending Follow-up, Faculty, Mentor, Recruiter, HR, Industry Professional.

### `contact_tags`

Junction. Composite PK `(contact_id, tag_id)`. Both cascade on delete.

### `interactions`

Per-touch log.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `contact_id` | uuid | FK → `contacts`, CASCADE |
| `type` | text | CHECK: `email | call | meeting | text | linkedin | event | other` |
| `direction` | text | CHECK: `inbound | outbound` |
| `subject` | text | |
| `summary` | text | |
| `outcome` | text | |
| `sentiment` | text | CHECK: `positive | neutral | negative` |
| `action_items` | text | |
| `contacted_by` | text | Team member name |
| `occurred_at` | timestamptz | Default `now()` |
| `created_at` | timestamptz | |

### `segments`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | |
| `description` | text | |
| `type` | text | CHECK: `static | dynamic` |
| `filter_definition` | jsonb | For dynamic segments |
| `created_by` | uuid | FK → `auth.users(id)` |
| `created_at` / `updated_at` | timestamptz | Auto-updated |

### `segment_contacts`

Junction for static segments. Composite PK `(segment_id, contact_id)`, cascade.

### `events`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | |
| `description` | text | |
| `type` | text | CHECK: `hackathon | workshop | meetup | info_session | career_fair | social | other` |
| `date` / `end_date` | timestamptz | |
| `location` | text | |
| `created_by` | uuid | FK → `auth.users(id)` |
| `created_at` / `updated_at` | timestamptz | Auto-updated |

### `event_contacts`

Junction. Composite PK `(event_id, contact_id)`, cascade.

| Column | Type | Notes |
|---|---|---|
| `event_id` | uuid | FK |
| `contact_id` | uuid | FK |
| `role` | text | CHECK: `sponsor | speaker | mentor | judge | volunteer | attendee | organizer | partner`. CRM role AT this event (not the contact's job title) |
| `sponsorship_tier` | text | e.g. Gold, Silver, Bronze |
| `sponsorship_value` | numeric | Dollar amount |
| `notes` | text | |
| `created_at` | timestamptz | |

### `audit_log`

Every INSERT/UPDATE/DELETE on the 8 public tables above fires `fn_audit_row()` and appends here.

| Column | Type | Notes |
|---|---|---|
| `id` | bigint | GENERATED identity PK |
| `occurred_at` | timestamptz | Default `now()` |
| `actor` | text | From `app.actor` session var (MCP path) or `auth.uid()::text` (dashboard JWT path) or `'unknown'` |
| `actor_source` | text | `session | jwt | unknown` |
| `op` | text | `INSERT | UPDATE | DELETE` |
| `table_name` | text | |
| `row_pk` | text | Single UUID or `a:b` composite |
| `row_before` | jsonb | Captured on UPDATE / DELETE |
| `row_after` | jsonb | Captured on INSERT / UPDATE |
| `changed_cols` | text[] | Populated on UPDATE only |

RLS: authenticated can SELECT + INSERT. UPDATE/DELETE revoked (append-only, enforced in DB).

## Types

### `rpc_result`

Standard return for every RPC:

```sql
(action   text,        -- 'created' | 'updated' | 'noop' | 'linked' | 'unlinked' | 'appended'
 entity   jsonb,       -- the canonical post-write row (or a summary object)
 warnings text[])      -- 'new_tag_created:X', 'phone_unparseable:Y', 'not_linked', …
```

## Functions

### Normalization helpers (pure)

| Function | Purpose |
|---|---|
| `util_title_case(text) → text` | `"  hello  world  "` → `"Hello World"` |
| `util_normalize_email(text) → text` | lowercase + trim + NULL if empty |
| `util_normalize_phone(text) → text` | E.164 output; NULL if unparseable |
| `normalize_org(text) → text` | strips trailing `Inc/Llc/Ltd/Corp/Co`, Title-Cases, collapses whitespace |

### RPCs (SECURITY DEFINER, `search_path = public, pg_temp`)

| Function | Purpose |
|---|---|
| `ingest_contact(email, first, last, phone, org, role, source, linkedin, note, tags[], owner, status, referred_by, unknown_tag_policy) → rpc_result` | Atomic upsert + note append + tag apply |
| `log_interaction(email, type, direction, occurred_at, subject, summary, outcome, sentiment, action_items, contacted_by) → rpc_result` | Append interaction row |
| `link_to_event(email, event_name, role, tier, value, notes) → rpc_result` | Idempotent upsert on event_contacts |
| `unlink_event_contact(email, event_name) → rpc_result` | Remove junction; noop if missing |
| `add_note(email, note) → rpc_result` | Append datestamped note |
| `set_followup(email, when, next_step) → rpc_result` | Set follow-up + step |
| `tag_contact(email, tag, action) → rpc_result` | add \| remove, case-insensitive lookup |
| `find_similar_contacts(query, threshold, limit) → setof row` | Fuzzy match via pg_trgm |
| `set_actor(email) → void` | Sets `app.actor` session var (dashboard server-side client uses this) |

All RPCs `GRANT EXECUTE TO authenticated`.

### Triggers

- `handle_updated_at()` → sets `updated_at = now()` on UPDATE (attached to `contacts`, `segments`, `events`).
- `fn_audit_row()` → writes to `audit_log` on INSERT/UPDATE/DELETE (attached to all 8 public tables).

## Views

### `hygiene_findings`

8 continuous data-quality checks unioned. Every row has `(check_id, detail jsonb, severity bigint)`:

| check_id | flags |
|---|---|
| `H1_unattributed_writes_7d` | rows in audit_log with `actor_source='unknown'` in last 7d |
| `H2_dup_candidate_contacts` | pairs with trigram similarity > 0.75 on `first_name+last_name+organization` |
| `H3_tags_under_2_uses` | non-core tags with < 2 applications |
| `H4_untagged_contacts` | contacts with zero `contact_tags` rows |
| `H5_orphaned_event_contacts` | rows pointing to deleted contact/event |
| `H6_interaction_on_churned` | interactions in last 30d on `status='churned'` contacts |
| `H7_placeholder_values` | emails / orgs / notes containing `test`, `tbd`, `example`, `xxx` |
| `H8_stale_active_contact` | `status='active'` with no interaction in 180d |

Weekly pattern: `SELECT check_id, count(*) FROM hygiene_findings GROUP BY 1 ORDER BY 1;`

## Extensions

- `pg_trgm` — trigram similarity for `find_similar_contacts` and `H2` hygiene check.
- `citext` — available (not currently applied to columns).
- `uuid-ossp`, `pgcrypto`, `pg_stat_statements`, `pg_graphql`, `supabase_vault` — Supabase defaults.

## RLS policies (reference)

All 8 CRM tables + `audit_log` use `"Authenticated full access"` → RLS acts as a binary "are you signed in" gate; real access control is `ALLOWED_EMAILS` + fail-closed middleware. This is intentional and documented in [plans/01-access-model.md](../plans/01-access-model.md).

`audit_log` is append-only: UPDATE/DELETE revoked from `authenticated` + `anon`.
