import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { displayName, formatStatus } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name } = await params;
  const orgName = decodeURIComponent(name);
  const supabase = await createClient();

  // Fetch contacts at this organization
  const { data: contacts } = await supabase
    .from("contacts")
    .select("*")
    .ilike("organization", orgName)
    .order("last_name", { ascending: true });

  if (!contacts || contacts.length === 0) {
    notFound();
  }

  // Get tags for these contacts
  const contactIds = contacts.map((c) => c.id);

  const [{ data: contactTagRows }, { data: allTags }, { data: eventContactRows }] =
    await Promise.all([
      supabase.from("contact_tags").select("*").in("contact_id", contactIds),
      supabase.from("tags").select("*").order("name"),
      supabase.from("event_contacts").select("*").in("contact_id", contactIds),
    ]);

  // Build tag map per contact
  const tagsById = new Map((allTags ?? []).map((t) => [t.id, t]));
  const contactTagMap = new Map<
    string,
    Array<{ id: string; name: string; color: string | null }>
  >();
  for (const ct of contactTagRows ?? []) {
    const tag = tagsById.get(ct.tag_id);
    if (!tag) continue;
    const existing = contactTagMap.get(ct.contact_id) ?? [];
    existing.push(tag);
    contactTagMap.set(ct.contact_id, existing);
  }

  // Get linked events
  const eventIds = [
    ...new Set((eventContactRows ?? []).map((ec) => ec.event_id)),
  ];
  const { data: events } =
    eventIds.length > 0
      ? await supabase.from("events").select("*").in("id", eventIds)
      : { data: [] };

  // Map events by contact
  const eventsByContact = new Map<
    string,
    Array<{ event_id: string; role: string | null }>
  >();
  for (const ec of eventContactRows ?? []) {
    const existing = eventsByContact.get(ec.contact_id) ?? [];
    existing.push({ event_id: ec.event_id, role: ec.role });
    eventsByContact.set(ec.contact_id, existing);
  }

  const eventsById = new Map((events ?? []).map((e) => [e.id, e]));

  // Collect all unique events for this company
  const companyEvents = eventIds
    .map((id) => eventsById.get(id))
    .filter(Boolean) as NonNullable<typeof events>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href="/companies"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Companies
            </Link>
            <span className="text-muted-foreground">/</span>
          </div>
          <h1 className="text-2xl font-bold">{orgName}</h1>
          <p className="text-muted-foreground">
            {contacts.length} contact{contacts.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {/* Contacts table */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Contacts</h2>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Job Title</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contacts.map((contact) => {
                const tags = contactTagMap.get(contact.id) ?? [];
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
                      {contact.role || "\u2014"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {contact.email || "\u2014"}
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
                      <div className="flex flex-wrap gap-1">
                        {tags.length === 0
                          ? "\u2014"
                          : tags.map((tag) => (
                              <Badge
                                key={tag.id}
                                variant="secondary"
                                className="text-xs"
                                style={
                                  tag.color
                                    ? {
                                        backgroundColor: `${tag.color}20`,
                                        color: tag.color,
                                        borderColor: `${tag.color}40`,
                                      }
                                    : undefined
                                }
                              >
                                {tag.name}
                              </Badge>
                            ))}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Events linked to contacts at this company */}
      {companyEvents.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3">
            Linked Events
            <span className="text-sm font-normal text-muted-foreground ml-2">
              ({companyEvents.length})
            </span>
          </h2>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Contacts Involved</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companyEvents.map((event) => {
                  // Find which contacts from this company are linked to this event
                  const linkedContacts = contacts.filter((c) => {
                    const ces = eventsByContact.get(c.id) ?? [];
                    return ces.some((ce) => ce.event_id === event.id);
                  });

                  const dateStr = event.date
                    ? new Date(event.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "\u2014";

                  return (
                    <TableRow key={event.id}>
                      <TableCell>
                        <Link
                          href={`/events/${event.id}`}
                          className="font-medium hover:underline"
                        >
                          {event.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {dateStr}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {linkedContacts
                          .map((c) => displayName(c))
                          .join(", ")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
    </div>
  );
}
