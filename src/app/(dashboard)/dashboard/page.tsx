import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { cn, displayName, relativeDate, formatStatus } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const INTERACTION_ICONS: Record<string, string> = {
  email: "\u2709\uFE0F",
  call: "\uD83D\uDCDE",
  meeting: "\uD83E\uDD1D",
  text: "\uD83D\uDCAC",
  linkedin: "\uD83D\uDD17",
  event: "\uD83D\uDCC5",
  other: "\uD83D\uDCCC",
};

export default async function DashboardPage() {
  const supabase = await createClient();

  const now = new Date().toISOString();
  const sevenDaysFromNow = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  // Run all stat queries in parallel
  const [
    { count: totalContacts },
    { count: activeContacts },
    { data: upcomingFollowups },
    { data: overdueFollowups },
    { count: totalEvents },
    { data: recentInteractions },
    { data: allContacts },
  ] = await Promise.all([
    // Total contacts
    supabase.from("contacts").select("*", { count: "exact", head: true }),
    // Active contacts
    supabase
      .from("contacts")
      .select("*", { count: "exact", head: true })
      .eq("status", "active"),
    // Upcoming follow-ups (next 7 days)
    supabase
      .from("contacts")
      .select("*")
      .gte("next_followup_at", now)
      .lte("next_followup_at", sevenDaysFromNow)
      .not("status", "in", '("closed","inactive")')
      .order("next_followup_at", { ascending: true })
      .limit(10),
    // Overdue follow-ups
    supabase
      .from("contacts")
      .select("*")
      .lt("next_followup_at", now)
      .not("status", "in", '("closed","inactive")')
      .order("next_followup_at", { ascending: true })
      .limit(10),
    // Total events
    supabase.from("events").select("*", { count: "exact", head: true }),
    // Recent interactions (last 10)
    supabase
      .from("interactions")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(10),
    // All contacts (for org grouping) - just org + role fields
    supabase
      .from("contacts")
      .select("id, organization, role, first_name, last_name"),
  ]);

  // Combine overdue + upcoming for the follow-ups table
  const followUpContacts = [
    ...(overdueFollowups ?? []),
    ...(upcomingFollowups ?? []),
  ].slice(0, 10);

  const overdueCount = (overdueFollowups ?? []).length;
  const upcomingCount = (upcomingFollowups ?? []).length;

  // Get contact names for interactions
  const interactionContactIds = [
    ...new Set((recentInteractions ?? []).map((i) => i.contact_id)),
  ];
  const { data: interactionContacts } =
    interactionContactIds.length > 0
      ? await supabase
          .from("contacts")
          .select("id, first_name, last_name, email")
          .in("id", interactionContactIds)
      : { data: [] };

  const contactMap = new Map(
    (interactionContacts ?? []).map((c) => [c.id, c])
  );

  // Group contacts by organization for companies overview
  const orgCounts = new Map<
    string,
    { count: number; roles: Map<string, number> }
  >();
  for (const c of allContacts ?? []) {
    const org = c.organization?.trim();
    if (!org) continue;
    const existing = orgCounts.get(org) ?? {
      count: 0,
      roles: new Map<string, number>(),
    };
    existing.count++;
    if (c.role) {
      const roleLower = c.role.toLowerCase();
      existing.roles.set(roleLower, (existing.roles.get(roleLower) ?? 0) + 1);
    }
    orgCounts.set(org, existing);
  }

  const topCompanies = [...orgCounts.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 15);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 mb-8">
        <StatCard label="Total Contacts" value={totalContacts ?? 0} href="/contacts" />
        <StatCard label="Active" value={activeContacts ?? 0} href="/contacts" />
        <StatCard
          label="Upcoming Follow-ups"
          value={upcomingCount}
          href="/follow-ups"
        />
        <StatCard
          label="Overdue"
          value={overdueCount}
          href="/follow-ups"
          variant={overdueCount > 0 ? "destructive" : "default"}
        />
        <StatCard label="Events" value={totalEvents ?? 0} href="/events" />
      </div>

      {/* Follow-ups section */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Upcoming Follow-ups</h2>
          <Link
            href="/follow-ups"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            View all
          </Link>
        </div>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Organization</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Follow-up</TableHead>
                <TableHead>Next Step</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {followUpContacts.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-muted-foreground py-8"
                  >
                    No follow-ups due. Nice work!
                  </TableCell>
                </TableRow>
              ) : (
                followUpContacts.map((contact) => {
                  const { label, overdue } = relativeDate(
                    contact.next_followup_at!
                  );
                  return (
                    <TableRow key={contact.id}>
                      <TableCell>
                        <Link
                          href={`/contacts/${contact.id}`}
                          className="font-medium hover:underline"
                        >
                          {displayName(contact)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {contact.organization || "\u2014"}
                      </TableCell>
                      <TableCell>
                        {contact.status ? (
                          <Badge variant="outline">
                            {formatStatus(contact.status)}
                          </Badge>
                        ) : (
                          "\u2014"
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "text-sm",
                            overdue
                              ? "text-red-600 font-medium"
                              : "text-foreground"
                          )}
                        >
                          {label}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-48 truncate">
                        {contact.next_step || "\u2014"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Recent interactions */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Recent Interactions</h2>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contact</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Summary</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(recentInteractions ?? []).length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground py-8"
                  >
                    No interactions logged yet.
                  </TableCell>
                </TableRow>
              ) : (
                (recentInteractions ?? []).map((interaction) => {
                  const contact = contactMap.get(interaction.contact_id);
                  const icon =
                    INTERACTION_ICONS[interaction.type] ?? "\uD83D\uDCCC";
                  const { label } = relativeDate(interaction.occurred_at);
                  return (
                    <TableRow key={interaction.id}>
                      <TableCell>
                        {contact ? (
                          <Link
                            href={`/contacts/${interaction.contact_id}`}
                            className="font-medium hover:underline"
                          >
                            {displayName(contact)}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            (unknown)
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          <span className="mr-1">{icon}</span>
                          {interaction.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-64 truncate">
                        {interaction.summary || interaction.subject || "\u2014"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {label}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Companies overview */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Top Companies</h2>
          <Link
            href="/companies"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            View all
          </Link>
        </div>
        {topCompanies.length === 0 ? (
          <p className="text-muted-foreground">
            No organizations found. Add organization names to your contacts.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topCompanies.map(([org, { count, roles }]) => {
              const roleLabels = [...roles.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([role, n]) => `${n} ${role}${n > 1 ? "s" : ""}`)
                .join(", ");

              return (
                <Link
                  key={org}
                  href={`/companies/${encodeURIComponent(org)}`}
                  className="rounded-md border p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="font-medium">{org}</div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {count} contact{count !== 1 ? "s" : ""}
                    {roleLabels && (
                      <span className="ml-1 text-xs">({roleLabels})</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  href,
  variant = "default",
}: {
  label: string;
  value: number;
  href: string;
  variant?: "default" | "destructive";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-md border p-4 hover:bg-muted/50 transition-colors",
        variant === "destructive" && value > 0 && "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950"
      )}
    >
      <div
        className={cn(
          "text-2xl font-bold",
          variant === "destructive" && value > 0 && "text-red-600"
        )}
      >
        {value}
      </div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </Link>
  );
}
