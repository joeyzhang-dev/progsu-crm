import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const TYPE_LABELS: Record<string, string> = {
  hackathon: "Hackathon",
  workshop: "Workshop",
  meetup: "Meetup",
  info_session: "Info Session",
  career_fair: "Career Fair",
  social: "Social",
  other: "Other",
};

export default async function EventsPage() {
  const supabase = await createClient();

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("date", { ascending: false });

  // Get contact counts for each event
  const eventIds = (events ?? []).map((e) => e.id);

  const { data: eventContactRows } =
    eventIds.length > 0
      ? await supabase
          .from("event_contacts")
          .select("event_id")
          .in("event_id", eventIds)
      : { data: [] };

  const contactCountMap = new Map<string, number>();
  (eventContactRows ?? []).forEach((row) => {
    contactCountMap.set(
      row.event_id,
      (contactCountMap.get(row.event_id) ?? 0) + 1
    );
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Events</h1>
        <Link href="/events/new">
          <Button>Create event</Button>
        </Link>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Contacts</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(events ?? []).length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-muted-foreground py-8"
                >
                  No events yet. Create one to get started.
                </TableCell>
              </TableRow>
            ) : (
              (events ?? []).map((event) => {
                const count = contactCountMap.get(event.id) ?? 0;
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
                    <TableCell>
                      <Badge variant="secondary">
                        {TYPE_LABELS[event.type] ?? event.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {dateStr}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {event.location || "\u2014"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {count} contact{count !== 1 ? "s" : ""}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
