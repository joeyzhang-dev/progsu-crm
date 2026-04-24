# Seeding Review — 2026-04-23

What the autonomous seeding pass did + what still needs your judgment. Generated after the Tier 2 intelligence-layer backfill.

## What got seeded (deterministic, already applied)

- **10 organizations** got a `domain` inferred from the majority non-personal email domain of their contacts (e.g. `mercedes-benz.com`, `equifax.com`, `amazon.com`).
- **4 partnerships** rows created from the existing sponsor `event_contacts` — all `stage='fulfilled'` since the events are in the past:
  - Mercedes-Benz R&D Info Session (`cycle=mercedes-benz-r-d-info-session`)
  - Hacklanta Spring 2026 × 3 (Equifax × 2 + one with `contact_email=null`)
- **1 alumni_profile** stub created for the single `Alumni`-tagged contact (class_year unknown, graduated=true).
- **`Judge` tag promoted to `is_core=true`** (32 uses — clearly a real CRM category, not event-specific).
- **`organizations.name` restored to original casing**: `IBM`, `ADP`, `ATDC`, `AWS`, `BlackRock`, `ISACA`, `MARTA`, `UPS`, `UKG`, `NCR`, `GE Aerospace`, etc. — `normalize_org` had mangled acronyms via `initcap` (e.g. `Ibm`); rewritten to match the most-common raw form from contacts.
- **Bad domain inferences nulled**: `IBM` had been set to `ieee.org` (single contact, wrong — contractor email); `GE Aerospace` had been set to `provisionaryllc.com` (same pattern). Both back to NULL for you to set properly.

---

## Review list 1 — orgs still missing `domain` (60 of 70)

Sorted by contact count. Higher counts first, because they're where domain inference pays back most. For each, either set `organizations.domain = 'company.com'` manually or add known aliases in `organizations.aliases` so future contacts resolve correctly.

| Org | Contacts | Suggested domain |
|---|---|---|
| Microsoft | 6 | microsoft.com |
| Cox | 5 | cox.com (parent — Cox Enterprises) |
| Cargill | 4 | cargill.com |
| Google | 4 | google.com |
| Southern Company | 4 | southernco.com |
| AWS | 2 | amazon.com (subsidiary — consider merging with Amazon?) |
| BlackRock | 2 | blackrock.com |
| Cox Automotive | 2 | coxautoinc.com |
| FanDuel | 2 | fanduel.com |
| Intuit | 2 | intuit.com |
| ISACA | 2 | isaca.org |
| LexisNexis | 2 | lexisnexis.com |
| NCR | 2 | ncr.com |
| NCR Voyix | 2 | ncrvoyix.com (spun out from NCR in 2023 — keep separate?) |
| Salesforce | 2 | salesforce.com |
| UKG | 2 | ukg.com |

Plus ~45 single-contact orgs: `Accenture`, `Amazon Web Services`, `Birlasoft Inc`, `Capital One`, `Cox Communications`, `Deluxe Corporation`, `Dematic`, `Department of Homeland Security`, `Elizaga.DEV`, `GE Aerospace`, `GE Vernova`, `General Motors`, `HackerHouse`, `IBM`, `IEEE Club (GSU)`, `Independent Consultant`, `Info Services LLC`, `Manhattan`, `MARTA`, `Medlytix`, `Minimed`, `MrBeast`, `NBA`, `NewsCloud LLC`, `Nexlayer`, `Oracle`, `Pangea`, `ParkDNA`, `PayPal`, `progsu`, `Regions Bank`, `Slalom LLC`, `State Farm`, `State Farm Insurance`, `Steven Capital`, `The Home Depot`, `Two Sigma`, `UGAHACKS`, `UPS`, `Visa Inc`, `Walmart/Sam's Club`, `Waymo LLC`, `YC Startup`.

Quick path to set a domain:

```sql
UPDATE public.organizations SET domain = 'microsoft.com' WHERE name = 'Microsoft';
```

---

## Review list 2 — duplicate-candidate orgs

Same entity, multiple rows. Low-risk merges — rewrite the "duplicate" contacts' `organization` text to the canonical one and the trigger will re-resolve `organization_id`.

| Canonical | Duplicates | Action |
|---|---|---|
| Amazon | `Amazon Web Services`, `AWS` | merge all three? Or keep AWS as separate business unit? |
| State Farm | `State Farm Insurance` | merge into `State Farm` |
| Cox | `Cox Automotive`, `Cox Communications` | **keep separate** — distinct Cox Enterprises subsidiaries |
| NCR | `NCR Voyix` | **keep separate** — NCR Voyix was spun out in 2023 |
| Visa | `Visa Inc` | merge into `Visa` |
| Mc Omni Media / Breakthrough6 | `Breakthrough6` | merge? These look like the same entity |

For a merge, e.g. State Farm Insurance → State Farm:

```sql
-- Re-point contacts, let trigger re-resolve org_id
UPDATE public.contacts
   SET organization = 'State Farm'
 WHERE organization = 'State Farm Insurance';

-- Delete the orphaned org (no contacts left)
DELETE FROM public.organizations
 WHERE name = 'State Farm Insurance'
   AND NOT EXISTS (SELECT 1 FROM public.contacts WHERE organization_id = organizations.id);
```

---

## Review list 3 — untagged contacts (47)

These have zero `contact_tags`. Most have an identifiable category from their role / source. Suggested tags in brackets; pick and apply via the `/tag-contact` path or dashboard.

**Recruiters / HR at target companies** (candidates for `Recruiter` + `Sponsor` + company-tier tags):

- Tryce Robinson @ ADP — Campus Recruiter — [Recruiter, Sponsor]
- Sam Brown @ Cox — Early Talent Pipelines — [Recruiter, Sponsor]
- Anne Egan @ Cox — Senior Recruiter — [Recruiter, Sponsor]
- Oneka @ Cargill — Talent/Recruiter — [Recruiter]
- Shanna Naeole @ FanDuel — Head of Early Talent Recruiter — [Recruiter, Sponsor]
- Annie Borders @ Manhattan — Senior Campus Recruitment — [Recruiter]
- Sam Mahra @ NCR — University Recruiter — [Recruiter]
- Yorian Melecio @ Panda Express — Talent Acquisition — [Recruiter]
- Frederick Salyers @ NBA — Head of Interns — [Recruiter]

**Industry Professionals / SWE contacts** (candidates for `Industry Professional`):

- Saadh Ahmed, Meet Patel @ Google — SWE
- Dennis Architetto @ Microsoft — SWE Manager ATL
- Jaya Krishna @ Microsoft — Research Scientist
- Sheldon Rodriguez @ Microsoft — Applied Science Redmond
- Gabriel Cherian @ Salesforce — SWE
- Raphael Palacio @ LexisNexis — SWE/Data Analyst
- Nick Ray @ Cox — SWE
- Badal Parek @ Two Sigma — SWE
- Robert Charity II @ UKG — SWE
- Luke Payton @ UKG — Business Dev Rep
- Amy Tin @ UPS — SWE
- Avolian Bingham @ Steven Capital — Investing Manager
- Jesse Jaramillo @ Pangea — Lead Engineer
- Jonathan Weaver @ MARTA — Head of IT
- Jeff Wright @ FanDuel — Data Engineer Manager
- Justin Moonjeli @ YC Startup — Founder + Quant SWE

**Special cases**:

- `joey zhang @ progsu — founder` → you. Tag `Current Board` + set `owner='Joey'` if not already.
- `Yamile Quispe @ HackerHouse — Founder + President` → likely `Partner` (peer student org).
- `Ryan Majd @ UGAHACKS — Tech Director` → `Partner`.
- `Varner Bryant @ General Motors` → `Industry Professional`.

**No-org / incomplete** (need source follow-up):

- Summer @ Cargill (no last name, no email)
- Khadijah P. @ Intuit (abbreviated name, no email)
- Aina S. @ Intuit (abbreviated, no email)

Full 47-entry list is in the DB:

```sql
SELECT email, first_name, last_name, organization, role, source
  FROM public.contacts c
 WHERE NOT EXISTS (SELECT 1 FROM public.contact_tags ct WHERE ct.contact_id = c.id)
 ORDER BY organization NULLS LAST, last_name;
```

---

## Review list 4 — `referred_by` text entries (2, both self-referential)

```
Gabriel Cherian → referred_by = "Gabriel Cherian"
Shardul Vaidya → referred_by = "Shardul Vaidya"
```

Both are self-referring — almost certainly data-entry errors (the form may have pre-filled with the contact's own name). Probably should be NULL'd. If they *did* refer someone, you'd know who.

To clear:

```sql
UPDATE public.contacts SET referred_by = NULL
 WHERE email IN ('cam.v737@gmail.com') OR id IN ('<gabriel-id>');
```

---

## Not seeded (requires your judgment)

- **`organizations.target_tier`**: no autonomous signal. Set `'dream' | 'target' | 'opportunistic' | 'none'` on the orgs you care about. This drives Q2 (`alumni at target-tier companies we've never contacted`) and Q7 (`historically-helpful alumni at targets`).
- **`contact_relationships` edges**: only 2 `referred_by` entries exist and they're self-referential. Seed manually as you remember intros: `INSERT INTO contact_relationships(from_contact_id, to_contact_id, type, strength, context) VALUES (...)`.
- **`alumni_profile` for the 55 Hacklanta Spring 2026 attendees** who are likely GSU students: would need class_year. Without that signal, the 1 existing Alumni tag is the only bright-line alumni.
- **Active / in-flight partnerships**: 4 partnerships are all fulfilled (past events). If you have a 2027 sponsor pipeline to backfill, create those manually:

```sql
INSERT INTO public.partnerships
  (organization_id, primary_contact_id, cycle, stage, tier, value, owner, next_step)
VALUES (
  (SELECT id FROM public.organizations WHERE name = 'Mercedes-Benz R&D, North America'),
  (SELECT id FROM public.contacts WHERE email = 'nina.sadler@mercedes-benz.com'),
  'hacklanta-2027', 'prospect', 'Gold', 15000, 'Joey',
  'Send 2027 proposal deck'
);
```

## Sanity check

After you work through the review lists, re-run:

```sql
SELECT * FROM public.hygiene_findings;
```

H4 (untagged contacts) should drop from 47 → single digits. H2 (dup-candidate contacts) may surface more once orgs are consolidated.
