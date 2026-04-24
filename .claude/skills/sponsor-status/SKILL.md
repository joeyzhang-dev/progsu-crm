---
name: sponsor-status
description: Show the full sponsorship / partnership picture for an organization — pipeline stage, historical sponsorships, primary contact, warmest intro path, target_tier, all interactions. Use when the user asks "how are we doing with Mercedes" or "what's our sponsor status at Stripe".
---

The user wants a complete picture of one organization as a (potential) sponsor/partner.

## What to do

1. **Find the org** — user probably gave a name; resolve to org id:
   ```sql
   SELECT id, name, domain, target_tier, aliases, kind
     FROM public.organizations
    WHERE lower(name) ILIKE '%<query>%' OR lower(domain) = lower('<query>')
    LIMIT 3;
   ```
   If multiple matches, ask the user to pick.

2. **Get the summary card**:
   ```sql
   SELECT public.org_network_summary('<org-uuid>');
   ```

3. **Pull sponsorship history**:
   ```sql
   SELECT * FROM public.sponsor_history('<org-uuid>');
   ```

4. **Warmest intro path** (useful if we haven't touched them recently):
   ```sql
   SELECT * FROM public.find_warm_intros('<org-uuid>', 2);
   ```

5. **Recent interactions** across all their contacts:
   ```sql
   SELECT i.occurred_at, i.type, i.direction, i.subject, c.first_name, c.last_name
     FROM public.interactions i
     JOIN public.contacts c ON c.id = i.contact_id
    WHERE c.organization_id = '<org-uuid>'
    ORDER BY i.occurred_at DESC LIMIT 10;
   ```

6. **Report** in one compact block:
   ```
   Mercedes-Benz — target_tier: target · kind: company
     Contacts: 4 (1 primary, 0 alumni)
     Warmest contact: Nina Sadler (score 82, Recruiter + Sponsor)
     Partnerships: 2 (1 fulfilled Hacklanta 2026 · $15K; 1 prospect Hacklanta 2027)
     Last touch: 2026-04-18 email inbound with Nina (positive)
     Warm-intro paths: via Carter Tierney (2-hop, strength 3)
     Next step: reach out re: 2027 sponsorship
   ```

7. **Suggest** an action if the pipeline looks stale.

See `docs/queries.md` for the 7 canonical queries + variations.
