import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { displayName } from "@/lib/utils";
import { queryDynamicSegment, type FilterDefinition, FILTERABLE_FIELDS } from "@/lib/segments";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function SegmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: segment } = await supabase
    .from("segments")
    .select("*")
    .eq("id", id)
    .single();

  if (!segment) notFound();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let contacts: any[] = [];
  let totalCount = 0;

  if (segment.type === "static") {
    const { data: scRows } = await supabase
      .from("segment_contacts")
      .select("contact_id")
      .eq("segment_id", id);

    const contactIds = (scRows ?? []).map((r) => r.contact_id);
    totalCount = contactIds.length;

    if (contactIds.length > 0) {
      const { data } = await supabase
        .from("contacts")
        .select("id, first_name, last_name, email, organization")
        .in("id", contactIds)
        .order("created_at", { ascending: false });
      contacts = data ?? [];
    }
  } else if (segment.filter_definition) {
    const result = await queryDynamicSegment(
      supabase,
      segment.filter_definition as unknown as FilterDefinition,
      { from: 0, to: 99 }
    );
    contacts = result.contacts;
    totalCount = result.count;
  }

  const filterDef = segment.filter_definition as unknown as FilterDefinition | null;

  // Fetch tag names for filter summary
  let tagNames = new Map<string, string>();
  if (filterDef) {
    const tagConditions = filterDef.conditions.filter((c) => c.field === "tags");
    if (tagConditions.length > 0) {
      const tagIds = tagConditions.map((c) => c.value);
      const { data: tags } = await supabase
        .from("tags")
        .select("id, name")
        .in("id", tagIds);
      (tags ?? []).forEach((t) => tagNames.set(t.id, t.name));
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{segment.name}</h1>
            <Badge variant="secondary">
              {segment.type === "dynamic" ? "Dynamic" : "Static"}
            </Badge>
          </div>
          {segment.description && (
            <p className="text-muted-foreground mt-1">{segment.description}</p>
          )}
        </div>
        <Link href={`/segments/${id}/edit`}>
          <Button variant="outline">Edit</Button>
        </Link>
      </div>

      {segment.type === "dynamic" && filterDef && (
        <div className="rounded-md border bg-muted/50 p-4 mb-6">
          <p className="text-sm font-medium mb-2">
            Matching {filterDef.match === "all" ? "all" : "any"} of:
          </p>
          <ul className="text-sm text-muted-foreground space-y-1">
            {filterDef.conditions.map((c, i) => {
              const fieldLabel =
                FILTERABLE_FIELDS.find((f) => f.value === c.field)?.label ?? c.field;
              const displayValue =
                c.field === "tags"
                  ? tagNames.get(c.value) ?? c.value
                  : c.value;
              return (
                <li key={i}>
                  {fieldLabel} {c.operator.replace(/_/g, " ")}{" "}
                  {!["is_empty", "is_not_empty", "is_true", "is_false"].includes(c.operator) && (
                    <span className="font-medium text-foreground">{displayValue}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-sm text-muted-foreground mb-4">
        {totalCount} contact{totalCount !== 1 ? "s" : ""}
      </p>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Organization</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-center text-muted-foreground py-8"
                >
                  No contacts in this segment
                </TableCell>
              </TableRow>
            ) : (
              contacts.map((contact) => (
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
                    {contact.email || "—"}
                  </TableCell>
                  <TableCell>{contact.organization || "—"}</TableCell>
                </TableRow>
              ))
            )}
            {totalCount > 100 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground py-4">
                  Showing first 100 of {totalCount} contacts
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
