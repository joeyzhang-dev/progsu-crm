# progsu CRM — Ingest Evals

Detect ingestion quality regressions before they land. Runs Claude Code against each case in `cases/` and diffs the resulting `audit_log` shape against the expected ops.

See `plans/09-feature-roadmap.md` Lane D for the design rationale.

## Structure

```
evals/
  cases/                 one YAML per scenario
    001-email-thread-sponsor.yaml
    002-meeting-notes-update.yaml
    ...
  run.sh                 semi-automated runner: loops cases, diffs DB state
  shape-diff.sql         helper that extracts audit_log shape for comparison
  runs/                  timestamped JSONL output (git-ignored)
```

## Case format

```yaml
id: 001-email-thread-sponsor
category: email_thread
input: |
  From: sarah@acme.com
  Subject: Re: Sponsorship for Hacklanta

  Hi Joey — yes, Acme wants to be a Gold sponsor again.
  Jane Doe (jane@acme.com) will coordinate logistics.
expected_ops:
  contacts: { inserts: 2, updates: 0 }
  tags: [Sponsor]             # apply or new-create
  interactions: { rows: 1, type: email, direction: inbound }
  warnings_expected: []       # OR list of warning prefixes expected
ambiguity_flag: false          # if true, the run SHOULD refuse and ask, not write
```

## Running

```bash
./evals/run.sh                    # runs all cases against a preview branch
./evals/run.sh 001 003            # runs specific cases
./evals/run.sh --production       # runs against prod (DANGEROUS — confirms before each)
```

Outputs per run: `evals/runs/<timestamp>.jsonl` with one line per case (`id, passed, actual_ops, expected_ops, deltas`).

## Adding new cases

1. Pick a real input you've ingested recently.
2. Dump the resulting audit_log shape:
   ```sql
   SELECT op, table_name, changed_cols FROM audit_log
   WHERE actor = 'mcp:jzhang1576@gmail.com'
     AND occurred_at > 'start-of-your-session'
   ORDER BY occurred_at;
   ```
3. Write a YAML case with that input + the shape as `expected_ops`.

## When to run

- Before any CLAUDE.md change.
- Before any RPC change.
- After a Claude model upgrade.
- Weekly in CI once Tier 3 is fully wired.

## Tier 3 status

This corpus ships with **8 starter cases**. Expand to ~25 per Lane D as real ingest patterns accumulate. The runner exists; the shape-diff SQL is a stub until a real case catalog justifies investment.
