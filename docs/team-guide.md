# progsu CRM — Team Guide

How to actually use this thing day-to-day. For admins who will work with the CRM, not for engineers debugging it.

If you haven't set up access yet, start with [`ONBOARDING.md`](../ONBOARDING.md).

---

## What this is (30-second version)

A contact database for **progsu** (GSU student tech org) and **Hacklanta** (the hackathon). It tracks alumni, sponsors, recruiters, mentors, industry pros — and the history of how we've worked with each of them.

There are **two ways to read or write** data — use whichever feels more natural for the task at hand. Both hit the same Supabase database.

```mermaid
flowchart LR
    You((You))
    UI[Next.js Dashboard<br/>browser]
    CC[Claude Code + MCP<br/>terminal]
    DB[(Supabase<br/>postgres)]

    You -->|clicks, forms| UI
    You -->|pastes text, asks| CC
    UI <-->|typed queries| DB
    CC <-->|typed RPCs + SQL| DB

    style DB fill:#22c55e,stroke:#000,color:#fff
```

- **Dashboard** — the web app. Good for: clicking through contacts, editing one record, looking at an event, filtering by tag.
- **Claude Code** — you type in the terminal. Good for: pasting an email thread, meeting notes, a roster CSV, and having Claude extract-and-write everything in one step. Also good for searches like *"find contacts at Google who could intro us to their recruiting team."*

> Rule of thumb: if you'd be typing a lot of form fields, use Claude Code. If you want to browse / skim, use the dashboard.

---

## The mental model

```mermaid
flowchart TB
    subgraph Inputs[Unstructured stuff you have]
        E1[Email threads]
        E2[Meeting notes]
        E3[Sponsor roster CSV]
        E4[LinkedIn profiles]
        E5[A quick update in your head]
    end

    subgraph Claude[Claude Code + MCP]
        C1[/ingest<br/>paste text]
        C2[/find<br/>search]
        C3[/follow-ups<br/>what's due]
        C4[/sponsor-status<br/>org picture]
        C5[/digest<br/>weekly rollup]
    end

    subgraph RPCs[Typed RPC layer]
        R1[ingest_contact<br/>upsert + tag + note]
        R2[log_interaction]
        R3[link_to_event]
        R4[find_similar_contacts]
        R5[set_followup]
    end

    subgraph Tables[Database]
        T1[(contacts)]
        T2[(organizations)]
        T3[(interactions)]
        T4[(partnerships)]
        T5[(events + event_contacts)]
        T6[(tags + contact_tags)]
        T7[(audit_log<br/>who did what)]
    end

    Browser[Next.js Dashboard]

    Inputs --> Claude
    Claude --> RPCs
    Browser --> RPCs
    Browser -.read-only views.-> Tables
    RPCs --> Tables

    Tables -.every write.-> T7

    style Claude fill:#3b82f6,stroke:#000,color:#fff
    style RPCs fill:#8b5cf6,stroke:#000,color:#fff
    style Browser fill:#f97316,stroke:#000,color:#fff
    style T7 fill:#ef4444,stroke:#000,color:#fff
```

Three things to internalize:

1. **Email is the dedupe key.** Same email = same contact. Case doesn't matter; whitespace doesn't matter.
2. **Notes are append-only.** You can never accidentally overwrite someone's notes. New notes get a `[YYYY-MM-DD]` prefix and stack on top of the old ones.
3. **Every write is audited.** `audit_log` records who did what, when, with what changes. Mistakes are recoverable via `/undo`.

---

## Common workflows

### 1. "I just got a sponsor email, add them to the CRM"

Open Claude Code in the repo. Paste the thread. Say `/ingest`.

Claude will:

- Extract every participant (sender, cc'd people).
- Upsert each one — if they already exist, update; if new, create with the email as the dedupe key.
- Log the email as an `interaction` (inbound or outbound based on the `From:`).
- Apply tags it can infer (`Sponsor`, `Recruiter`, etc.) — and warn you about any new tag it created so you can confirm.
- Report back: `✓ Updated 2 contacts, created 1, logged 1 interaction.`

### 2. "What needs follow-up this week?"

In Claude Code: `/follow-ups`. It runs the cadence rules to auto-surface stale Sponsors / Alumni / Mentors / Partners, then shows what's due.

Or in the dashboard: go to **Follow-ups**. Overdue items are red.

### 3. "Find Nina at Mercedes"

In Claude Code: `/find nina mercedes`. Fuzzy search by name, email, or organization. Ranked by similarity score. Shows tags + last-interaction date inline.

Or in the dashboard: go to **Contacts**, use the search box.

### 4. "What's our history with Mercedes?"

In Claude Code: `/sponsor-status mercedes`.

Claude assembles: contact count at Mercedes, warmest internal contact, active partnerships, sponsorship history across all Hacklantas (tier + $), recent interactions. Single compact report.

### 5. "Show me the weekly rollup"

In Claude Code: `/digest`. Overdue follow-ups, stale sponsors, lapsed renewals, pipeline deltas (who moved stages this week), new contacts added, new tags.

You can also hit **/health** in the dashboard for quality metrics + hygiene findings.

### 6. "I made a mistake, undo the last change"

In Claude Code: `/undo 1`. Shows what's about to be reversed; you confirm; Claude rebuilds the prior state from `audit_log.row_before`.

Hard cap at 20 reversals per invocation. For anything bigger, ask Joey.

### 7. "Ingest my last Gmail thread about sponsorship"

In Claude Code: `/gmail-to-crm <search query>`. Pulls the thread via the Gmail MCP, extracts participants, logs interactions, offers to advance sponsor pipeline stage if the language suggests commitment. Labels the thread `crm-synced` in Gmail so it's not re-ingested.

---

## Typical lifecycle of one sponsor contact

```mermaid
sequenceDiagram
    actor Joey
    participant Claude
    participant DB as Supabase

    Note over Joey,DB: Week 1 — First contact

    Joey->>Claude: /ingest (pastes cold-outreach email reply)
    Claude->>DB: find_similar_contacts('Nina Mercedes')
    DB-->>Claude: no matches
    Claude->>DB: ingest_contact(nina@mercedes-benz.com, tags=[Sponsor, Recruiter])
    DB-->>Claude: action=created, warnings=[]
    Claude->>DB: log_interaction(type=email, direction=inbound, sentiment=positive)
    Claude->>Joey: ✓ Created Nina Sadler + logged email

    Note over Joey,DB: Week 2 — Meeting

    Joey->>Claude: /ingest (pastes meeting notes)
    Claude->>DB: ingest_contact(nina@...) — merge new notes
    Claude->>DB: log_interaction(type=meeting)
    Claude->>DB: set_followup(when=+1 week, step='Send proposal')
    Claude->>Joey: ✓ Updated Nina + logged meeting + follow-up set

    Note over Joey,DB: Week 3 — Closing

    Joey->>Claude: /ingest (sponsor confirms commitment)
    Claude->>DB: log_interaction(type=email, sentiment=positive)
    Joey->>Claude: also advance the partnership
    Claude->>DB: UPDATE partnerships SET stage='committed'
    Note right of DB: Trigger auto-creates event_contacts row
    Claude->>Joey: ✓ Mercedes Hacklanta 2027 → committed · $15K · Gold
```

---

## The 7 questions the CRM is built to answer instantly

These are the intelligence queries. Each has a canonical SQL form (see [`docs/queries.md`](queries.md)) and/or a typed RPC.

1. **Who works at Company X who could intro us to their recruiting team?**
2. **Which alumni are at target-tier companies we've never contacted?**
3. **Who gave us $X last cycle but has gone silent this cycle?** (`lapsed_sponsors`)
4. **What's the warmest intro path to Company Y?** (`find_warm_intros`, 1–2 hops)
5. **Full sponsorship history for Company Z?** (`sponsor_history`)
6. **Who's warmest in our network right now?** (`engagement_ranking`)
7. **Which alumni have historically helped progsu AND are now at target companies?**

Ask Claude these in natural language — it'll compose the RPC call for you.

---

## Tag canon (12 core tags)

Always pick from these first before creating a new tag. Claude will warn you if it auto-creates a non-core tag.

| Tag | When to use |
|---|---|
| **Alumni** | Former progsu/GSU members |
| **Current Board** | Active progsu exec team |
| **Former Board** | Past progsu exec board |
| **Sponsor** | Corporate or org sponsors (or potential sponsors) |
| **Partner** | Other student orgs, IEEE, etc. |
| **Outreach** | Active outreach targets |
| **Pending Follow-up** | Needs a follow-up action |
| **Faculty** | Professors, advisors, academic staff |
| **Mentor** | Industry mentors |
| **Recruiter** | Corporate recruiters, TA |
| **HR** | HR contacts at companies |
| **Industry Professional** | Engineers, PMs, other industry |
| **Judge** | (non-canonical historically; now promoted to core after heavy use) |

Event-specific tags (e.g. `Hacklanta Spring 2026`, `Mercedes Event`) are fine — they auto-create with `is_core=false` and Joey promotes keepers weekly.

---

## Conventions (short version)

- **Email is truth** — always the dedupe key.
- **Append, don't overwrite** — notes stack with `[YYYY-MM-DD]` date stamps.
- **Report what you did** — Claude always tells you what changed.
- **Set `source`** — where did this contact come from? (`hackathon 2026`, `email intro`, `linkedin`, `referral`)
- **Use tags liberally** — but prefer the core 12 first.
- **Confirm before large deletes** — if Claude proposes deleting something, double-check.

Longer version with examples: see [`CLAUDE.md`](../CLAUDE.md).

---

## When something looks off

- **Page says "Nothing due this week"** but you expected to see people → run `/follow-ups` (it runs the cadence rules, which surfaces stale contacts you didn't manually set a date on).
- **Claude auto-created a tag you don't like** → `SELECT name FROM tags WHERE NOT is_core ORDER BY created_at DESC;` in Claude Code, then promote, rename, or delete.
- **Duplicate contacts** → `/health` flags them under `H2_dup_candidate_contacts` (pg_trgm similarity >0.75 on name+org). Pick one as canonical, merge via Claude Code.
- **Stale data** → `SELECT * FROM public.hygiene_findings;` shows the 8 data-quality checks. `/health` page renders them.

---

## Where to go for more

| Topic | Doc |
|---|---|
| Setting up access as a new admin | [`ONBOARDING.md`](../ONBOARDING.md) |
| Full operator playbook for Claude Code | [`CLAUDE.md`](../CLAUDE.md) |
| Column-level schema reference | [`docs/schema.md`](schema.md) |
| The 7 intelligence queries + raw SQL | [`docs/queries.md`](queries.md) |
| Admin access model (three control planes) | [`plans/01-access-model.md`](../plans/01-access-model.md) |
| Current execution state of the product | [`plans/08-execution-status.md`](../plans/08-execution-status.md) |
| What's on the roadmap + phased rollout | [`plans/09-feature-roadmap.md`](../plans/09-feature-roadmap.md) |
| One-off data cleanup tasks (tagging, org merges) | [`docs/seeding-review.md`](seeding-review.md) |

---

## Getting help

- Ping **Joey** in Slack.
- If Claude Code gets confused or keeps making the same mistake, the playbook lives in `CLAUDE.md` at the repo root — it's what Claude reads. Update it if you notice a gap.
- If the dashboard is misbehaving, open an issue (eventually — for now, just message Joey).
