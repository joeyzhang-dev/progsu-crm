---
name: digest
description: Generate the weekly CRM digest — overdue follow-ups, stale sponsors, lapsed renewals, pipeline deltas, new contacts added, tags created. Use when the user asks "give me the weekly digest" or "what changed this week".
---

The user wants the weekly state-of-the-CRM digest.

## What to do

1. **Overdue follow-ups**:
   ```sql
   SELECT first_name, last_name, organization, owner, next_followup_at, next_step
     FROM public.followups_due_this_week
    WHERE next_followup_at < now()
    ORDER BY next_followup_at;
   ```

2. **Stale sponsors** (Sponsor tag + active + no interaction in 45d):
   ```sql
   SELECT c.first_name, c.last_name, c.organization,
          s.last_interaction_at, s.relationship_score
     FROM public.contacts c
     JOIN public.contact_tags ct ON ct.contact_id = c.id
     JOIN public.tags t ON t.id = ct.tag_id
     LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
    WHERE t.name = 'Sponsor' AND c.status = 'active'
      AND (s.last_interaction_at IS NULL OR s.last_interaction_at < now() - interval '45 days')
    ORDER BY s.last_interaction_at NULLS FIRST;
   ```

3. **Lapsed sponsors from last year**:
   ```sql
   SELECT * FROM public.lapsed_sponsors('hacklanta-2027', 'hacklanta-2026');
   ```
   (Adjust cycle names as needed — ask user if unsure.)

4. **New contacts added this week** (from audit_log):
   ```sql
   SELECT c.first_name, c.last_name, c.email, c.organization, a.occurred_at
     FROM public.audit_log a
     JOIN public.contacts c ON c.id::text = a.row_pk
    WHERE a.table_name = 'contacts' AND a.op = 'INSERT'
      AND a.occurred_at > now() - interval '7 days'
    ORDER BY a.occurred_at DESC;
   ```

5. **Pipeline deltas** (partnership stage changes in last 7d):
   ```sql
   SELECT p.stage, o.name, p.cycle, p.stage_changed_at, p.value
     FROM public.partnerships p
     JOIN public.organizations o ON o.id = p.organization_id
    WHERE p.stage_changed_at > now() - interval '7 days'
    ORDER BY p.stage_changed_at DESC;
   ```

6. **New tags** created this week:
   ```sql
   SELECT name, is_core, created_at FROM public.tags
    WHERE created_at > now() - interval '7 days' AND NOT is_core
    ORDER BY created_at DESC;
   ```
   Flag non-core tags for Joey to review / promote.

7. **Format as markdown** for easy paste into Slack / email:
   ```
   ## progsu CRM Digest — <dates>

   **Overdue follow-ups (X)**
   - Nina Sadler @ Mercedes · Send proposal deck · 3d overdue
   - ...

   **Stale sponsors (Y)**
   - ...

   **Pipeline deltas (Z)**
   - Mercedes → negotiating (was pitched) · $15K · Hacklanta 2027

   **This week: N new contacts · M new tags (review: ...)**
   ```

8. **Offer follow-ups**: "want me to draft nudges for the overdue?" or "want to promote these new tags to core?"
