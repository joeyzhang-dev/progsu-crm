---
name: gmail-to-crm
description: Pull a recent Gmail thread and ingest it into the CRM — extract participants via ingest_contact, log each turn via log_interaction. Use when the user says "ingest that email thread", "pull my latest emails from X", or "sync this Gmail convo".
---

The user wants a Gmail thread (or list of threads) mapped into the CRM. Uses the Gmail MCP tools (`mcp__claude_ai_Gmail__*`) already connected to the session, plus the CRM RPCs.

## What to do

1. **Find the thread(s)**. If the user pasted a thread ID, use it. Otherwise search:
   ```
   mcp__claude_ai_Gmail__search_threads(query: "<user query>", max_results: 5)
   ```
   If the query is vague, show the top 5 and ask which to ingest.

2. **Fetch the full thread**:
   ```
   mcp__claude_ai_Gmail__get_thread(thread_id: "...")
   ```
   This returns every message + full headers. Preserve the chronological order.

3. **Extract participants**. From `From:` and `To:` headers across all messages, build a deduplicated list of `(email, display name)` tuples. Exclude the operator's own email.

4. **For each participant**, call `ingest_contact` — use just email + first/last from display name + `p_source => 'gmail'` + a short summary note. Prepend `SET LOCAL app.actor`. Capture the returned `warnings[]`.

5. **For each message in the thread**, call `log_interaction`:
   - `p_email` = sender's email (the `From:` of that message)
   - `p_type` = `'email'`
   - `p_direction` = `'outbound'` if sender is us, else `'inbound'`
   - `p_subject` = message subject
   - `p_summary` = first ~300 chars of body (NOT the full email — PII)
   - `p_sentiment` = inferred (positive/neutral/negative)
   - `p_occurred_at` = message timestamp
   - `p_contacted_by` = 'Joey' (or the operator)

6. **Stage-advance check** — if the thread mentions "yes", "confirmed", "accept", "let's do it" from a sponsor contact, and there's an open partnership in an earlier stage, offer to advance:
   ```sql
   UPDATE public.partnerships
      SET stage = 'committed', notes = notes || E'\n[auto] confirmed via email ' || <message_id>
    WHERE primary_contact_id = (SELECT id FROM public.contacts WHERE email = '<sender>')
      AND stage IN ('pitched', 'negotiating')
    RETURNING *;
   ```
   Ask user before executing.

7. **Label the thread in Gmail** so it's not re-ingested:
   ```
   mcp__claude_ai_Gmail__label_thread(thread_id, label_name: 'crm-synced')
   ```
   (Create the label first if missing via `create_label`.)

8. **Report**:
   ```
   ✓ Ingested thread "Partnership proposal" (Mercedes)
     3 participants (2 created, 1 updated)
     5 interactions logged (4 inbound, 1 outbound)
     Pipeline: Mercedes partnership pitched → negotiating (stage-advanced)
     Gmail label: crm-synced
   ```

## Guardrails

- **Never auto-delete a contact** based on an unsubscribe reply — set `email_subscribed = false` via a separate UPDATE, surface to user.
- **PII**: log summaries, NOT raw email body text, in `interactions.summary`.
- **Bounces**: if the thread is a bounce (`no-reply@`, `mailer-daemon`, etc.), log a `sentiment='negative'` interaction and flag the contact for review; do not label the bounce thread `crm-synced`.
- **Attribution**: every RPC call must be inside the same payload as `SET LOCAL app.actor = 'mcp:<your-email>'`.
