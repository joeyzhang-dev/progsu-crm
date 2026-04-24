---
name: ingest
description: Ingest unstructured CRM text — email thread, meeting notes, sponsor roster CSV, LinkedIn profile, shorthand update — via typed RPCs. Extracts contacts, logs interactions, applies tags. Use when the user pastes text and says "add this to the CRM" or "ingest" or similar.
---

The user invoked `/ingest` and either (a) pasted text in the same message, or (b) is about to paste. If there's no pasted content yet, ask for it in one line.

## What to do

1. **Classify the pattern** (see `CLAUDE.md` dispatch table):
   - `From:` / `Subject:` / `>` quoting → email thread
   - CSV headers or many comma-rows → roster import
   - `linkedin.com/in/` → profile
   - Bullet list with "discussed" / "action items" → meeting notes
   - `<name> at <org> is now <role>` → shorthand update

   If confidence < 0.8, ask which pattern before writing.

2. **Extract entities**: for each contact, pull email (required), name, phone, organization, role (job title), any tags the context suggests.

3. **For each contact, call**:
   ```sql
   SET LOCAL app.actor = 'mcp:<your-email>';
   SELECT public.ingest_contact(
     p_email => '...',
     p_first_name => '...',
     p_last_name => '...',
     p_phone => '...',
     p_organization => '...',
     p_role => '...',
     p_source => '<short provenance>',
     p_note => '<verbatim quote or short summary>',
     p_tags => ARRAY['...'],
     p_owner => 'Joey'
   );
   ```

4. **Log interactions** for each meaningful exchange:
   ```sql
   SELECT public.log_interaction(
     p_email => '...', p_type => 'email|call|meeting|...',
     p_direction => 'inbound|outbound',
     p_subject => '...', p_summary => '...',
     p_sentiment => 'positive|neutral|negative',
     p_contacted_by => 'Joey'
   );
   ```

5. **Surface warnings**: the RPC response includes `warnings[]` with entries like `new_tag_created:X` or `phone_unparseable:Y`. Tell the user about them so they can review.

6. **If a name + organization could match an existing contact** and no email was given, call `find_similar_contacts('name org', 0.50, 5)` first and confirm with the user before creating.

7. **Report** concisely at the end:
   ```
   ✓ Ingested N contacts, M tags, K interactions.
     contacts: ... (created/updated/both)
     tags: ... (X new — please confirm)
     next: /follow-ups to see due items
   ```

See `CLAUDE.md` for canonical tag list and ambiguity protocols.
