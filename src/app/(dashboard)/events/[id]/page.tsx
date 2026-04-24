import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { displayName } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EventContactManager } from "@/components/events/event-contact-manager";

const TYPE_LABELS: Record<string, string> = {
  hackathon: "Hackathon",
  workshop: "Workshop",
  meetup: "Meetup",
  info_session: "Info Session",
  career_fair: "Career Fair",
  social: "Social",
  other: "Other",
};

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .single();

  if (!event) notFound();

  // Get linked contacts with their contact info
  const { data: eventContactRows } = await supabase
    .from("event_contacts")
    .select("*")
    .eq("event_id", id);

  const contactIds = (eventContactRows ?? []).map((ec) => ec.contact_id);

  const { data: contacts } =
    contactIds.length > 0
      ? await supabase.from("contacts").select("*").in("id", contactIds)
      : { data: [] };

  const contactsById = new Map(
    (contacts ?? []).map((c) => [c.id, c])
  );

  // Merge event_contacts with contact info
  const linkedContacts = (eventContactRows ?? []).map((ec) => ({
    ...ec,
    contact: contactsById.get(ec.contact_id) ?? null,
  }));

  const dateStr = event.date
    ? new Date(event.date).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const endDateStr = event.end_date
    ? new Date(event.end_date).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{event.name}</h1>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant="secondary">
              {TYPE_LABELS[event.type] ?? event.type}
            </Badge>
            {event.location && (
              <span className="text-muted-foreground">{event.location}</span>
            )}
          </div>
        </div>
        <Link href={`/events/${id}/edit`}>
          <Button variant="outline">Edit</Button>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2 mb-8">
        <div className="space-y-4">
          {dateStr && (
            <div>
              <h2 className="text-sm font-medium text-muted-foreground mb-1">
                Date
              </h2>
              <p>
                {dateStr}
                {endDateStr && dateStr !== endDateStr && ` \u2014 ${endDateStr}`}
              </p>
            </div>
          )}
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Location
            </h2>
            <p>{event.location || "\u2014"}</p>
          </div>
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Description
            </h2>
            <p className="whitespace-pre-wrap">
              {event.description || "\u2014"}
            </p>
          </div>
        </div>
      </div>

      {/* Event contacts section */}
      <div className="border-t pt-6">
        <h2 className="text-base font-semibold mb-4">
          Contacts
          {linkedContacts.length > 0 && (
            <span className="text-sm font-normal text-muted-foreground ml-2">
              ({linkedContacts.length})
            </span>
          )}
        </h2>
        <EventContactManager
          eventId={id}
          linkedContacts={linkedContacts.map((lc) => ({
            contact_id: lc.contact_id,
            role: lc.role,
            sponsorship_tier: lc.sponsorship_tier,
            sponsorship_value: lc.sponsorship_value,
            notes: lc.notes,
            contact_name: lc.contact
              ? displayName(lc.contact)
              : "(unknown)",
            contact_email: lc.contact?.email ?? null,
          }))}
        />
      </div>
    </div>
  );
}
