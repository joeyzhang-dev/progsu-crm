import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// POST /api/digest
// Body: { owner?: string; to?: string[]; dry_run?: boolean }
//
// Queries followups_due_this_week + pipeline deltas from the last 7d and
// emails the digest via Resend to `to` (or the authenticated user's email
// if not provided). Intended to be called either (a) manually from the
// dashboard, or (b) by a scheduled Vercel Cron / pg_cron job at 08:00 daily.
//
// STATUS: Resend provisioning is blocked on RESEND_API_KEY. Until that is set,
// this route returns a preview payload (dry_run=true or missing key) instead
// of sending email, so the rest of the wiring can be exercised.

type FollowUp = {
  contact_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization: string | null;
  owner: string | null;
  next_followup_at: string | null;
  next_step: string | null;
  status: string | null;
  relationship_score: number | null;
  tags: string[] | null;
};

function formatMarkdownDigest(followups: FollowUp[], owner: string | null): string {
  const now = Date.now();
  const overdue = followups.filter(
    (f) => f.next_followup_at && new Date(f.next_followup_at).getTime() < now
  );
  const dueSoon = followups.filter(
    (f) => f.next_followup_at && new Date(f.next_followup_at).getTime() >= now
  );

  const fmtRow = (f: FollowUp) => {
    const name =
      [f.first_name, f.last_name].filter(Boolean).join(" ") || f.email || f.contact_id;
    const dueStr = f.next_followup_at
      ? new Date(f.next_followup_at).toLocaleDateString()
      : "—";
    return `- **${name}** @ ${f.organization ?? "—"} · due ${dueStr} · ${f.next_step ?? "—"}`;
  };

  const lines: string[] = [];
  lines.push(
    `## progsu CRM digest${owner ? ` — ${owner}` : ""} — ${new Date().toLocaleDateString()}`,
    ""
  );
  if (overdue.length > 0) {
    lines.push(`### Overdue (${overdue.length})`, ...overdue.map(fmtRow), "");
  }
  if (dueSoon.length > 0) {
    lines.push(`### Due this week (${dueSoon.length})`, ...dueSoon.map(fmtRow), "");
  }
  if (overdue.length === 0 && dueSoon.length === 0) {
    lines.push("Nothing due. Nice work.", "");
  }
  lines.push(
    `---`,
    `Open the dashboard: http://localhost:3000/follow-ups · Attribution-check: \`SELECT * FROM public.hygiene_findings\`.`
  );
  return lines.join("\n");
}

export async function POST(request: Request) {
  const body: { owner?: string; to?: string[]; dry_run?: boolean } = await request
    .json()
    .catch(() => ({}));
  const ownerFilter = body?.owner ?? null;
  const explicitTo = body?.to ?? null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Query the view via an untyped cast — view not in generated Database types.
  const untyped = supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        order: (
          col: string,
          opts: { ascending: boolean }
        ) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
      };
    };
  };

  const { data, error } = await untyped
    .from("followups_due_this_week")
    .select("*")
    .order("next_followup_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let followups: FollowUp[] = (data ?? []) as FollowUp[];
  if (ownerFilter) {
    followups = followups.filter(
      (f) => (f.owner ?? "").toLowerCase() === ownerFilter.toLowerCase()
    );
  }

  const markdown = formatMarkdownDigest(followups, ownerFilter);
  const apiKey = process.env.RESEND_API_KEY;

  // No key → preview mode. Returns the rendered markdown so the caller (cron,
  // dashboard, Claude Code) can see what would have been sent.
  if (!apiKey || body.dry_run) {
    return NextResponse.json({
      sent: false,
      preview: true,
      reason: !apiKey ? "RESEND_API_KEY not set" : "dry_run requested",
      markdown,
      counts: { total: followups.length },
    });
  }

  const recipients = explicitTo ?? (user.email ? [user.email] : []);
  if (recipients.length === 0) {
    return NextResponse.json(
      { error: "no recipient: pass `to: [...]` or have an email on the authed user" },
      { status: 400 }
    );
  }

  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "progsu CRM <digest@progsu.com>",
      to: recipients,
      subject: `progsu CRM digest — ${new Date().toLocaleDateString()}`,
      text: markdown,
    }),
  });

  if (!resendRes.ok) {
    const errText = await resendRes.text().catch(() => "");
    return NextResponse.json(
      { error: `resend ${resendRes.status}: ${errText}`, markdown },
      { status: 502 }
    );
  }

  return NextResponse.json({
    sent: true,
    recipients,
    counts: { total: followups.length },
  });
}
