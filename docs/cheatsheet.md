# progsu CRM — Cheatsheet

**What it is**: Contact DB for progsu + Hacklanta. Alumni, sponsors, recruiters, mentors, events, interactions, sponsorship pipeline.

**Two ways in, one DB**:

```
You ─► Dashboard (browser)     ─┐
                                 ├─► Supabase
You ─► Claude Code (terminal)  ─┘
```

- **Dashboard** → click through contacts, edit one record, browse.
- **Claude Code** → paste unstructured text (emails, notes, CSVs) and it writes for you.

---

## Commands (in Claude Code, inside the repo)

| Command | Does |
|---|---|
| `/ingest` + paste | extract contacts + log interaction + apply tags |
| `/find <query>` | fuzzy search by name / email / org |
| `/follow-ups` | what's due this week (runs cadence rules first) |
| `/sponsor-status <org>` | full org picture: history + warm intro + pipeline |
| `/digest` | weekly rollup: overdue, stale, new, pipeline deltas |
| `/undo <N>` | reverse your last N writes (cap 20) |
| `/gmail-to-crm <query>` | pull a Gmail thread and ingest it |

---

## Three rules to internalize

1. **Email is the dedupe key.** Same email = same person. Case doesn't matter.
2. **Notes append, never overwrite.** `[YYYY-MM-DD]` prefix, stacks on top.
3. **Every write is audited.** `/undo` rebuilds from the audit log.

---

## Tag canon (use these first)

`Alumni` · `Current Board` · `Former Board` · `Sponsor` · `Partner` · `Outreach` · `Pending Follow-up` · `Faculty` · `Mentor` · `Recruiter` · `HR` · `Industry Professional` · `Judge`

Event-specific tags (`Hacklanta Spring 2026`, `Mercedes Event`) auto-create — Joey curates weekly.

---

## Dashboard pages

- `/contacts` — browse, filter by tag, search
- `/companies` — aggregated by organization
- `/events` — events + who attended/sponsored/judged
- `/segments` — static lists + dynamic filter rules
- `/tags` — manage tag taxonomy
- `/follow-ups` — what's due this week, overdue in red
- `/health` — quality metrics + hygiene findings

---

## When something's off

- Claude made a weird tag → check `/health` under H3 (low-use tags); `UPDATE tags SET is_core=true WHERE name='...';` to promote, or delete.
- Dup contacts → `/health` under H2 flags candidates.
- "No follow-ups showing" → run `/follow-ups` (it re-runs cadence rules).
- Total confusion → full playbook: `CLAUDE.md`. Team guide: `docs/team-guide.md`.

---

**Access issues?** → `ONBOARDING.md`
**Want the flow chart + deeper reference?** → `docs/team-guide.md`
**Stuck?** → ping Joey in Slack.
