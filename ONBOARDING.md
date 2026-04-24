# Onboarding a new progsu CRM admin

This is the step-by-step guide for a new admin. It walks through two parallel tracks — **Dashboard access** (web app) and **Claude Code + MCP access** (terminal). You don't have to do both; see `plans/01-access-model.md` for the access tiers and what each unlocks.

> **Heads up**: admin #2 rollout is still gated on the P0 items in `plans/04-action-items.md` and `plans/08-execution-status.md`. Don't follow this guide solo yet — coordinate with Joey first.

## Prerequisites — what Joey should have given you

- [ ] Supabase project invite (check email).
- [ ] A link to the team password manager with the shared `.env.local` values — only needed if you'll run the dev server locally.
- [ ] A calendar slot for your first supervised MCP write (~15 min).

If any of these is missing, stop and ping Joey before continuing.

---

## Track A — Dashboard access (~10 min)

Enough for: browsing contacts, editing records, managing tags / segments / events, running CSV imports.

1. **Accept the Supabase invite.** Open the email, click the link, sign in to Supabase with your Google account.
2. **Send Joey your Google email** so he can add it to `ALLOWED_EMAILS` in Vercel env vars and redeploy (~2 min).
3. **Sign in at the deployed app** (ask Joey for the URL). Click *Sign in with Google* and use the same Google account.
4. **Verify**: you should land on `/contacts` and see the contact list. If you get an *unauthorized* error, your email isn't in `ALLOWED_EMAILS` yet.

Done. You can now use the dashboard.

---

## Track B — Claude Code + Supabase MCP (~15 min)

Enough for: unstructured ingest (emails, meeting notes, rosters), bulk data repair, anything easier in SQL than through forms.

### 1. Generate a Supabase personal access token (PAT)

1. Go to <https://supabase.com/dashboard/account/tokens>.
2. Click *Generate new token*. Name it `progsu-crm-<your-name>`.
3. Copy it immediately — you can't see it again.
4. Save it to your password manager.

### 2. Install Claude Code and sign in

Follow <https://claude.ai/download> to install. Verify:

```bash
claude --version
```

Claude Pro or Max is required (see `plans/05-open-questions.md` Q3 for the current plan requirement).

### 3. Clone the repo

```bash
git clone https://github.com/progsu/progsu-crm.git
cd progsu-crm
```

### 4. Export your PAT

Add this line to your shell profile (`~/.zshrc` for zsh, `~/.bashrc` for bash):

```bash
export SUPABASE_ACCESS_TOKEN=sbp_your_personal_token_here
```

Open a new terminal. Verify:

```bash
echo $SUPABASE_ACCESS_TOKEN
```

Should print your token. If blank, your shell isn't loading the profile — ping Joey.

### 5. Verify MCP connectivity

In the repo directory:

```bash
claude
```

Ask: *"list the tables in our Supabase project"*.

Claude should use the `mcp__supabase__list_tables` tool and return the 8 CRM tables (`contacts`, `tags`, `contact_tags`, `interactions`, `segments`, `segment_contacts`, `events`, `event_contacts`).

If it says the MCP isn't connected, see **Troubleshooting** below.

### 6. Read `CLAUDE.md`

Before your first write, read `CLAUDE.md` end to end. It's the playbook — conventions, tag taxonomy, dedupe rules, and the attribution convention (set `app.actor` before every write).

### 7. Supervised first write

At your calendar slot, share your terminal or transcript with Joey. Pick one real piece of unstructured input (an email, meeting notes) and ask Claude Code to ingest it. Joey watches the proposed SQL and your confirmations.

You're considered onboarded after two supervised clean writes.

---

## Optional — running the dev server locally

Only needed if you want to work on the app code itself. Not required for normal CRM admin work.

1. Install Node 20+ and `npm`.
2. In the repo:
   ```bash
   npm install
   cp .env.example .env.local
   ```
3. Fill in `.env.local` with the shared values from the password manager:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `ALLOWED_EMAILS` (include your email)
   - Leave `SUPABASE_SERVICE_ROLE_KEY` blank unless Joey has explicitly given you maintainer responsibility.
4. Run:
   ```bash
   npm run dev
   ```
5. Visit <http://localhost:3000> and sign in.

---

## Troubleshooting

### "MCP isn't connected" in Claude Code

- Verify `echo $SUPABASE_ACCESS_TOKEN` prints your token in the same terminal where you ran `claude`.
- Make sure you ran `claude` from inside the repo so `.mcp.json` is picked up.
- If you just added the export to your profile, open a fresh terminal.
- `cat .mcp.json` should show the Supabase MCP config with `--project-ref=swywlhmwehsvzomxyigk`.

### "Unauthorized" when signing in to the dashboard

- Your Google email isn't in `ALLOWED_EMAILS`. Ask Joey to add it (Vercel env vars → redeploy).

### "No such project" from the Supabase MCP

- Your PAT is valid but doesn't have access to the `swywlhmwehsvzomxyigk` project. Confirm you accepted the project invite in the Supabase dashboard.

### I accidentally committed my PAT

- Revoke it immediately at <https://supabase.com/dashboard/account/tokens>.
- Generate a new one, update your shell profile.
- `git reset` the commit if you haven't pushed; force-push a rewrite if you did (coordinate with Joey).
- Tell Joey.

---

## Offboarding

When you leave the team, Joey will:

1. Remove your email from `ALLOWED_EMAILS`.
2. Remove you from the Supabase project.

You should:

1. Revoke your PAT at <https://supabase.com/dashboard/account/tokens>.
2. Delete the export from your shell profile.
3. Clear the team password manager share.

No shared-secret rotation is required, because no one ever shared their personal PAT.

---

## What's next

- Read `plans/` for the broader operating model and the current execution state.
- Your first real write is supervised; after that, you're solo.
- If the terminal workflow is painful for you, flag it. There's no plan to build an in-app copilot right now, but the signal matters — see `plans/06-deferred.md` for the triggers that would change that decision.
