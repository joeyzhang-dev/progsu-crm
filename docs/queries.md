# progsu CRM — Canonical Business Queries

The 7 questions the Tier 2 intelligence layer is built to answer instantly. Each query matches what an admin actually asks before a sponsor pitch, an alumni outreach, or a lapsed-relationship recovery.

Most are wrapped as typed RPCs (see [CLAUDE.md](../CLAUDE.md) RPC catalog). Raw SQL is provided here so humans can read and adapt.

---

## Q1 — Who works at Company X who could intro us to their recruiting team?

```sql
SELECT c.id, c.first_name, c.last_name, c.role,
       s.relationship_score, s.last_interaction_at
FROM public.contacts c
JOIN public.organizations o ON o.id = c.organization_id
LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
LEFT JOIN public.contact_tags ct ON ct.contact_id = c.id
LEFT JOIN public.tags t ON t.id = ct.tag_id
WHERE o.domain = 'google.com'          -- or o.name ILIKE 'google%'
  AND (c.role ILIKE '%recruit%' OR t.name IN ('Recruiter','HR'))
ORDER BY s.relationship_score DESC NULLS LAST;
```

Use this before cold-emailing a company. If a warm contact exists, route through them.

## Q2 — Alumni at target-tier companies we've never contacted

```sql
SELECT c.first_name, c.last_name, c.email, o.name AS current_org, ap.class_year
FROM public.contacts c
JOIN public.alumni_profile ap ON ap.contact_id = c.id
JOIN public.organizations o ON o.id = c.organization_id
LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
WHERE o.target_tier IN ('dream','target')
  AND s.last_interaction_at IS NULL
ORDER BY ap.class_year DESC;
```

These are high-leverage warm intros waiting to happen. Alumni already have affinity; target-tier orgs are sponsors we want.

## Q3 — Gave us $X last cycle but silent this cycle

Wrapped as `lapsed_sponsors(current_cycle, prev_cycle)`:

```sql
SELECT * FROM public.lapsed_sponsors('hacklanta-2027', 'hacklanta-2026')
ORDER BY last_value DESC NULLS LAST;
```

Monday-morning "who do I need to save" list.

## Q4 — Warmest intros to Company Y (1–2 hops)

Wrapped as `find_warm_intros(target_org_id, max_hops)`:

```sql
SELECT * FROM public.find_warm_intros(
  (SELECT id FROM public.organizations WHERE name ILIKE 'Stripe%'),
  2
);
```

Path score decays with hops and is boosted by relationship strength. Start from contacts tagged `Current Board` and traverse `contact_relationships` edges.

Seed the graph first: add `contact_relationships(from_contact_id, to_contact_id, type, strength, …)` rows as you learn them (manual or from interaction context).

## Q5 — Full sponsorship history for an organization

Wrapped as `sponsor_history(org_id)`:

```sql
SELECT * FROM public.sponsor_history(
  (SELECT id FROM public.organizations WHERE name ILIKE 'Mercedes%')
);
```

Returns every `partnerships` row ever for that org, joined to the event it was for, ordered newest first. Use before an outreach so you know the history.

## Q6 — Engagement ranking: who's warm right now

Wrapped as `engagement_ranking(tag_filter, limit)`:

```sql
-- All Sponsors ranked by current warmth
SELECT * FROM public.engagement_ranking('Sponsor', 20);

-- Everyone top 50
SELECT * FROM public.engagement_ranking(NULL, 50);
```

`relationship_score` (0–100) combines recency, frequency, and positive-sentiment signal from `v_contact_signals`.

## Q7 — Historically-helpful alumni now at target companies

```sql
SELECT c.first_name, c.last_name, o.name AS current_org, ap.class_year,
       COUNT(ec.*) FILTER (WHERE ec.role IN ('mentor','judge','speaker')) AS past_help_count,
       ARRAY_AGG(DISTINCT e.name) FILTER (WHERE ec.role IN ('mentor','judge','speaker')) AS events_helped
FROM public.contacts c
JOIN public.alumni_profile ap ON ap.contact_id = c.id
JOIN public.organizations o ON o.id = c.organization_id
LEFT JOIN public.event_contacts ec ON ec.contact_id = c.id
LEFT JOIN public.events e ON e.id = ec.event_id
WHERE o.target_tier IN ('dream','target')
GROUP BY c.id, o.name, ap.class_year
HAVING COUNT(ec.*) FILTER (WHERE ec.role IN ('mentor','judge','speaker')) > 0
ORDER BY past_help_count DESC;
```

Alumni who've shown up for progsu in the past AND are now at companies we want as sponsors = best sponsor outreach candidates.

---

## Supporting queries

### Full network summary for an org

```sql
SELECT public.org_network_summary(
  (SELECT id FROM public.organizations WHERE name ILIKE 'Mercedes%')
);
```

Returns a single jsonb object: contact_count, alumni_count, total_sponsored, warmest_contact_id, partnership_count, active_partnership_stages.

### Follow-ups due this week

```sql
SELECT * FROM public.followups_due_this_week;
```

View of every active contact whose `next_followup_at` is within 7 days. Drives the `/dashboard/follow-ups` page.

Auto-populate from cadence rules:

```sql
SELECT public.apply_followup_rules();   -- returns count of contacts newly surfaced
```

Schedule nightly via pg_cron once you want it automated (Tier 3).

### Hygiene check (any time)

```sql
SELECT check_id, count(*) FROM public.hygiene_findings GROUP BY check_id;
SELECT * FROM public.hygiene_findings WHERE check_id = 'H2_dup_candidate_contacts';
```
