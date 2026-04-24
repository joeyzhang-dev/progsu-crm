---
name: find
description: Fuzzy-search CRM contacts by name, email, organization, or free-form query via find_similar_contacts. Use when the user asks "find Jane at Mercedes" or "search for Nina" or "who do we know at Google".
---

The user wants to find contacts. The query may be a name, email fragment, org, or free-form.

## What to do

1. **Call the fuzzy RPC**:
   ```sql
   SELECT * FROM public.find_similar_contacts('<user query>', 0.30, 10);
   ```

2. **Interpret scores** (see `CLAUDE.md`):
   - `≥ 0.80` → definite match (highlight as "same person")
   - `0.50 – 0.79` → probable match
   - `0.30 – 0.49` → candidate
   - `< 0.30` → exclude (the RPC already filters these)

3. **Show** the top results with: name, email, organization, role, tags, last_interaction_at, match_score, match_basis.

4. **If the user is trying to find contacts at a specific org**, also run:
   ```sql
   SELECT id, first_name, last_name, role FROM public.contacts
   WHERE organization_id = (SELECT id FROM public.organizations WHERE lower(name) ILIKE '%<org>%' LIMIT 1);
   ```
   And combine results.

5. **If no results ≥ 0.50**, tell the user plainly and offer to run `find_similar_contacts` with a looser threshold (0.2) or to `ingest_contact` a new one.

6. **Offer next action**: "want to see N's full record?" → link to `/contacts/<id>` or run a targeted query.

See `CLAUDE.md` for the RPC catalog and `docs/queries.md` for related SQL.
