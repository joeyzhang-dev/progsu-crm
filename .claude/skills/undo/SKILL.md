---
name: undo
description: Reverse the last N CRM writes by the current operator using audit_log.row_before. Use when the user says "undo that", "revert my last change", or "undo the last 3 writes".
---

The user wants to reverse recent CRM writes.

## What to do

1. **Parse N** from the input. Default to 1 if unspecified. Hard cap at 20 — ask before proceeding with more.

2. **Pull the last N writes by the current operator**:
   ```sql
   SELECT id, occurred_at, op, table_name, row_pk, row_before, row_after
     FROM public.audit_log
    WHERE actor = 'mcp:<your-email>'
    ORDER BY occurred_at DESC
    LIMIT <N>;
   ```

3. **Show the user** what's about to be undone, one line each:
   ```
   1. UPDATE contacts · jane@acme.com · status: null → active  (2 min ago)
   2. INSERT tags · "Acme Corp Event"  (3 min ago)
   ```
   Wait for `yes` / `no` / `all` / `1,2,4` before proceeding.

4. **Reverse each approved op**:
   - **DELETE** row (op='INSERT') → rebuild row from `row_after` and issue an `INSERT` restoring it. Tricky if FKs point at it — warn.
   - **UPDATE** op='UPDATE' → issue an UPDATE that sets every column in `row_before` back. Use `UPDATE <table> SET ... WHERE id = row_pk`.
   - **INSERT** (op='DELETE') → rebuild from `row_before`, `INSERT` restoring it.

   Prepend `SET LOCAL app.actor = 'mcp:<your-email>:undo-<audit_id>';` so the reversal itself is attributable and distinguishable.

5. **Composite PKs** (contact_tags / segment_contacts / event_contacts) — split `row_pk` by `:`, use each part.

6. **Limitations** (state these upfront):
   - Cannot undo CASCADE deletes beyond the direct write.
   - Cannot undo audit_log rows themselves (append-only by RLS).
   - Cannot undo schema changes.
   - If the current row was further modified after the target op, `row_before` reconstruction may overwrite subsequent work — warn.

7. **Report**:
   ```
   ✓ Reverted 3 operations.
     - contacts update on jane@acme.com  (status reset to null)
     - tags insert "Acme Corp Event"      (deleted)
     - contact_tags insert               (deleted)
   ```
