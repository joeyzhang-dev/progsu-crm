---
name: follow-ups
description: Show what CRM follow-ups are due this week. Runs apply_followup_rules() first to auto-surface stale sponsors/alumni/mentors per the cadence rules, then queries followups_due_this_week view. Use when the user asks "what needs follow-up" or "what's on deck this week" or "who's going dark".
---

The user wants to see outstanding follow-ups.

## What to do

1. **Run the cadence rules first** to auto-surface anyone newly stale:
   ```sql
   SET LOCAL app.actor = 'mcp:<your-email>';
   SELECT public.apply_followup_rules();
   ```
   Tell the user how many contacts were newly surfaced ("N contacts auto-surfaced by cadence rules").

2. **Query the view**:
   ```sql
   SELECT * FROM public.followups_due_this_week ORDER BY next_followup_at NULLS LAST;
   ```

3. **Group by owner** if there are multiple. Sort by due date within each owner; highlight overdue (next_followup_at < now).

4. **Accept filters** from the user:
   - `/follow-ups overdue` → filter WHERE next_followup_at < now()
   - `/follow-ups owner:joey` → filter WHERE lower(owner) = 'joey'
   - `/follow-ups sponsors` → join contact_tags + tags WHERE lower(name) = 'sponsor'

5. **Format** as a compact table:
   ```
   OVERDUE (3):
     Nina Sadler · Mercedes · 2d overdue · Send proposal deck
     ...
   DUE THIS WEEK (5):
     ...
   ```

6. **Offer next actions**: "want me to draft follow-up messages for the top 3?" or "mark any of these as contacted?"

See `docs/queries.md` for the raw SQL and `CLAUDE.md` for the RPC catalog.
