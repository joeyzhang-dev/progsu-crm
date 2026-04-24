"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface LinkedContact {
  contact_id: string;
  role: string | null;
  sponsorship_tier: string | null;
  sponsorship_value: number | null;
  notes: string | null;
  contact_name: string;
  contact_email: string | null;
}

interface SearchResult {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization: string | null;
}

const ROLE_OPTIONS = [
  { value: "attendee", label: "Attendee" },
  { value: "sponsor", label: "Sponsor" },
  { value: "speaker", label: "Speaker" },
  { value: "mentor", label: "Mentor" },
  { value: "judge", label: "Judge" },
  { value: "volunteer", label: "Volunteer" },
  { value: "organizer", label: "Organizer" },
  { value: "partner", label: "Partner" },
];

export function EventContactManager({
  eventId,
  linkedContacts: initialLinked,
}: {
  eventId: string;
  linkedContacts: LinkedContact[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [linked, setLinked] = useState(initialLinked);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedContact, setSelectedContact] = useState<SearchResult | null>(
    null
  );
  const [role, setRole] = useState("attendee");
  const [sponsorshipTier, setSponsorshipTier] = useState("");
  const [sponsorshipValue, setSponsorshipValue] = useState("");
  const [notes, setNotes] = useState("");
  const [adding, setAdding] = useState(false);

  const linkedIds = new Set(linked.map((lc) => lc.contact_id));

  const doSearch = useCallback(
    async (query: string) => {
      if (!query.trim()) {
        setResults([]);
        return;
      }
      setSearching(true);
      const { data } = await supabase
        .from("contacts")
        .select("id, first_name, last_name, email, organization")
        .or(
          `first_name.ilike.%${query}%,last_name.ilike.%${query}%,email.ilike.%${query}%,organization.ilike.%${query}%`
        )
        .limit(10);
      setResults(data ?? []);
      setSearching(false);
    },
    [supabase]
  );

  function handleSearchChange(value: string) {
    setSearch(value);
    // Debounce-ish: search after user types
    if (value.length >= 2) {
      doSearch(value);
    } else {
      setResults([]);
    }
  }

  function contactDisplayName(c: SearchResult): string {
    const parts = [c.first_name, c.last_name].filter(Boolean);
    if (parts.length > 0) return parts.join(" ");
    return c.email ?? "(unnamed)";
  }

  async function handleAdd() {
    if (!selectedContact) return;
    setAdding(true);

    const { error } = await supabase.from("event_contacts").insert({
      event_id: eventId,
      contact_id: selectedContact.id,
      role: role || null,
      sponsorship_tier: sponsorshipTier || null,
      sponsorship_value: sponsorshipValue
        ? parseFloat(sponsorshipValue)
        : null,
      notes: notes || null,
    });

    if (error) {
      toast.error("Failed to link contact");
      setAdding(false);
      return;
    }

    // Add to local state
    setLinked((prev) => [
      ...prev,
      {
        contact_id: selectedContact.id,
        role: role || null,
        sponsorship_tier: sponsorshipTier || null,
        sponsorship_value: sponsorshipValue
          ? parseFloat(sponsorshipValue)
          : null,
        notes: notes || null,
        contact_name: contactDisplayName(selectedContact),
        contact_email: selectedContact.email,
      },
    ]);

    // Reset form
    setSelectedContact(null);
    setSearch("");
    setResults([]);
    setRole("attendee");
    setSponsorshipTier("");
    setSponsorshipValue("");
    setNotes("");
    setAdding(false);
    toast.success("Contact linked to event");
    router.refresh();
  }

  async function handleRemove(contactId: string) {
    const { error } = await supabase
      .from("event_contacts")
      .delete()
      .eq("event_id", eventId)
      .eq("contact_id", contactId);

    if (error) {
      toast.error("Failed to remove contact");
      return;
    }

    setLinked((prev) => prev.filter((lc) => lc.contact_id !== contactId));
    toast.success("Contact removed from event");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Existing linked contacts table */}
      {linked.length > 0 && (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Sponsorship Tier</TableHead>
                <TableHead>Sponsorship Value</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linked.map((lc) => (
                <TableRow key={lc.contact_id}>
                  <TableCell>
                    <Link
                      href={`/contacts/${lc.contact_id}`}
                      className="font-medium hover:underline"
                    >
                      {lc.contact_name}
                    </Link>
                    {lc.contact_email && (
                      <p className="text-xs text-muted-foreground">
                        {lc.contact_email}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {lc.role ? (
                      <Badge variant="outline" className="capitalize">
                        {lc.role}
                      </Badge>
                    ) : (
                      "\u2014"
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {lc.sponsorship_tier || "\u2014"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {lc.sponsorship_value != null
                      ? `$${lc.sponsorship_value.toLocaleString()}`
                      : "\u2014"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {lc.notes || "\u2014"}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemove(lc.contact_id)}
                      className="text-destructive hover:text-destructive"
                    >
                      Remove
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add contact form */}
      <div className="border rounded-md p-4 space-y-4">
        <h3 className="text-sm font-semibold">Add contact to event</h3>

        {/* Search */}
        <div className="space-y-2">
          <Label htmlFor="contact-search">Search contacts</Label>
          <Input
            id="contact-search"
            placeholder="Search by name, email, or organization..."
            value={search}
            onChange={(e) =>
              handleSearchChange((e.target as HTMLInputElement).value)
            }
          />
          {searching && (
            <p className="text-xs text-muted-foreground">Searching...</p>
          )}
          {results.length > 0 && !selectedContact && (
            <div className="border rounded-md max-h-40 overflow-y-auto">
              {results
                .filter((r) => !linkedIds.has(r.id))
                .map((result) => (
                  <button
                    key={result.id}
                    onClick={() => {
                      setSelectedContact(result);
                      setSearch(contactDisplayName(result));
                      setResults([]);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  >
                    <span className="font-medium">
                      {contactDisplayName(result)}
                    </span>
                    {result.organization && (
                      <span className="text-xs text-muted-foreground">
                        {result.organization}
                      </span>
                    )}
                  </button>
                ))}
              {results.filter((r) => !linkedIds.has(r.id)).length === 0 && (
                <p className="px-3 py-2 text-sm text-muted-foreground">
                  All matching contacts are already linked
                </p>
              )}
            </div>
          )}
        </div>

        {selectedContact && (
          <>
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">
                Selected: {contactDisplayName(selectedContact)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedContact(null);
                  setSearch("");
                }}
              >
                Clear
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="event-role">Role</Label>
                <select
                  id="event-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sponsorship-tier">Sponsorship tier</Label>
                <Input
                  id="sponsorship-tier"
                  placeholder="e.g. Gold, Silver, Bronze"
                  value={sponsorshipTier}
                  onChange={(e) =>
                    setSponsorshipTier(
                      (e.target as HTMLInputElement).value
                    )
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sponsorship-value">Sponsorship value ($)</Label>
                <Input
                  id="sponsorship-value"
                  type="number"
                  placeholder="0"
                  value={sponsorshipValue}
                  onChange={(e) =>
                    setSponsorshipValue(
                      (e.target as HTMLInputElement).value
                    )
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="event-contact-notes">Notes</Label>
                <Input
                  id="event-contact-notes"
                  placeholder="Optional notes"
                  value={notes}
                  onChange={(e) =>
                    setNotes((e.target as HTMLInputElement).value)
                  }
                />
              </div>
            </div>
            <Button onClick={handleAdd} disabled={adding}>
              {adding ? "Adding..." : "Add contact"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
