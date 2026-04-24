import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cn, displayName, relativeDate, formatStatus } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ContactTagPicker } from "@/components/contacts/contact-tag-picker";
import type { Database } from "@/lib/supabase/types";

type Interaction = Database["public"]["Tables"]["interactions"]["Row"];

const INTERACTION_ICONS: Record<string, string> = {
  email: "✉",
  call: "📞",
  meeting: "🤝",
  text: "💬",
  linkedin: "🔗",
  event: "📅",
  other: "📌",
};

const SENTIMENT_COLORS: Record<string, string> = {
  positive: "text-green-600",
  neutral: "text-muted-foreground",
  negative: "text-red-600",
};

function InteractionItem({ interaction }: { interaction: Interaction }) {
  const icon = INTERACTION_ICONS[interaction.type] ?? "📌";
  const date = new Date(interaction.occurred_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="flex gap-3 py-3 border-b last:border-0">
      <span className="text-lg leading-none mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-medium capitalize">{interaction.type}</span>
          <Badge variant="outline" className="text-xs">
            {interaction.direction}
          </Badge>
          {interaction.sentiment && (
            <span
              className={cn(
                "text-xs font-medium",
                SENTIMENT_COLORS[interaction.sentiment]
              )}
            >
              {interaction.sentiment}
            </span>
          )}
          <span className="text-xs text-muted-foreground ml-auto">{date}</span>
        </div>
        {interaction.subject && (
          <p className="text-sm font-medium">{interaction.subject}</p>
        )}
        {interaction.summary && (
          <p className="text-sm text-muted-foreground">{interaction.summary}</p>
        )}
        {interaction.outcome && (
          <p className="text-sm">
            <span className="font-medium">Outcome:</span> {interaction.outcome}
          </p>
        )}
        {interaction.action_items && (
          <p className="text-sm">
            <span className="font-medium">Action items:</span>{" "}
            {interaction.action_items}
          </p>
        )}
        {interaction.contacted_by && (
          <p className="text-xs text-muted-foreground">
            By {interaction.contacted_by}
          </p>
        )}
      </div>
    </div>
  );
}

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: contact } = await supabase
    .from("contacts")
    .select("*")
    .eq("id", id)
    .single();

  if (!contact) notFound();

  const [
    { data: allTags },
    { data: contactTagRows },
    { data: interactions },
    { data: eventContactRows },
  ] = await Promise.all([
    supabase.from("tags").select("*").order("name"),
    supabase.from("contact_tags").select("*").eq("contact_id", id),
    supabase
      .from("interactions")
      .select("*")
      .eq("contact_id", id)
      .order("occurred_at", { ascending: false }),
    supabase.from("event_contacts").select("*").eq("contact_id", id),
  ]);

  // Fetch event details for linked events
  const eventIds = (eventContactRows ?? []).map((ec) => ec.event_id);
  const { data: events } =
    eventIds.length > 0
      ? await supabase.from("events").select("*").in("id", eventIds)
      : { data: [] };

  const eventsById = new Map((events ?? []).map((e) => [e.id, e]));
  const contactEvents = (eventContactRows ?? []).map((ec) => ({
    ...ec,
    event: eventsById.get(ec.event_id) ?? null,
  }));

  const assignedTagIds = new Set(
    contactTagRows?.map((ct) => ct.tag_id) ?? []
  );
  const assignedTags = (allTags ?? []).filter((t) =>
    assignedTagIds.has(t.id)
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{displayName(contact)}</h1>
          {contact.organization && (
            <p className="text-muted-foreground">{contact.organization}</p>
          )}
        </div>
        <Link href={`/contacts/${id}/edit`}>
          <Button variant="outline">Edit</Button>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Left column: contact info */}
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Email
            </h2>
            <p>{contact.email || "\u2014"}</p>
          </div>
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Phone
            </h2>
            <p>{contact.phone || "\u2014"}</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h2 className="text-sm font-medium text-muted-foreground mb-1">
                Job Title
              </h2>
              <p>{contact.role || "\u2014"}</p>
            </div>
            <div>
              <h2 className="text-sm font-medium text-muted-foreground mb-1">
                Source
              </h2>
              <p>{contact.source || "\u2014"}</p>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Subscriptions
            </h2>
            <div className="flex gap-2">
              <Badge
                variant={contact.email_subscribed ? "default" : "secondary"}
              >
                Email {contact.email_subscribed ? "subscribed" : "unsubscribed"}
              </Badge>
              <Badge
                variant={contact.sms_subscribed ? "default" : "secondary"}
              >
                SMS {contact.sms_subscribed ? "subscribed" : "unsubscribed"}
              </Badge>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-1">
              Notes
            </h2>
            <p className="whitespace-pre-wrap">{contact.notes || "\u2014"}</p>
          </div>

          {/* Outreach info section */}
          <div className="border-t pt-4 mt-4">
            <h2 className="text-base font-semibold mb-3">Outreach</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  Owner
                </h3>
                <p>{contact.owner || "\u2014"}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  Status
                </h3>
                <p>
                  {contact.status ? (
                    <Badge variant="outline">
                      {formatStatus(contact.status)}
                    </Badge>
                  ) : (
                    "\u2014"
                  )}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  Next Follow-up
                </h3>
                {contact.next_followup_at ? (
                  (() => {
                    const { label, overdue } = relativeDate(
                      contact.next_followup_at
                    );
                    return (
                      <p
                        className={cn(
                          "text-sm",
                          overdue
                            ? "text-red-600 font-medium"
                            : "text-foreground"
                        )}
                      >
                        {label}{" "}
                        <span className="text-xs text-muted-foreground">
                          (
                          {new Date(
                            contact.next_followup_at
                          ).toLocaleDateString()}
                          )
                        </span>
                      </p>
                    );
                  })()
                ) : (
                  <p>{"\u2014"}</p>
                )}
              </div>
              <div className="col-span-2">
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  Next Step
                </h3>
                <p>{contact.next_step || "\u2014"}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  LinkedIn
                </h3>
                {contact.linkedin_url ? (
                  <a
                    href={contact.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-600 hover:underline"
                  >
                    {contact.linkedin_url}
                  </a>
                ) : (
                  <p>{"\u2014"}</p>
                )}
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  Referred By
                </h3>
                <p>{contact.referred_by || "\u2014"}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: tags + interactions */}
        <div className="space-y-6">
          <div>
            <h2 className="text-sm font-medium text-muted-foreground mb-2">
              Tags
            </h2>
            <div className="flex flex-wrap gap-1 mb-3">
              {assignedTags.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tags</p>
              ) : (
                assignedTags.map((tag) => (
                  <Badge
                    key={tag.id}
                    variant="secondary"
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
                ))
              )}
            </div>
            <ContactTagPicker
              contactId={id}
              allTags={allTags ?? []}
              assignedTagIds={Array.from(assignedTagIds)}
            />
          </div>

          {/* Events */}
          <div>
            <h2 className="text-base font-semibold mb-3">
              Events
              {contactEvents.length > 0 && (
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  ({contactEvents.length})
                </span>
              )}
            </h2>
            {contactEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Not linked to any events yet.
              </p>
            ) : (
              <div className="border rounded-md divide-y">
                {contactEvents.map((ce) => (
                  <div
                    key={ce.event_id}
                    className="flex items-center justify-between px-3 py-2"
                  >
                    <div>
                      <Link
                        href={`/events/${ce.event_id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {ce.event?.name ?? "(unknown event)"}
                      </Link>
                      {ce.role && (
                        <Badge
                          variant="outline"
                          className="ml-2 capitalize text-xs"
                        >
                          {ce.role}
                        </Badge>
                      )}
                      {ce.event?.date && (
                        <p className="text-xs text-muted-foreground">
                          {new Date(ce.event.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </p>
                      )}
                    </div>
                    {ce.sponsorship_value != null && (
                      <span className="text-sm text-muted-foreground">
                        ${ce.sponsorship_value.toLocaleString()}
                        {ce.sponsorship_tier && ` (${ce.sponsorship_tier})`}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactions timeline */}
          <div>
            <h2 className="text-base font-semibold mb-3">
              Interactions
              {interactions && interactions.length > 0 && (
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  ({interactions.length})
                </span>
              )}
            </h2>
            {!interactions || interactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No interactions logged yet.
              </p>
            ) : (
              <div className="border rounded-md px-3">
                {interactions.map((interaction) => (
                  <InteractionItem
                    key={interaction.id}
                    interaction={interaction}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
