import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { ContactTable } from "@/components/contacts/contact-table";
import { CsvImport } from "@/components/contacts/csv-import";

const PAGE_SIZE = 50;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string; tag?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const search = params.search || "";
  const page = Math.max(1, parseInt(params.page || "1", 10));
  const tagFilter = params.tag || "";
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // Build contact query
  let query = supabase.from("contacts").select("*", { count: "exact" });

  if (search) {
    query = query.or(
      `first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%,organization.ilike.%${search}%`
    );
  }

  // If filtering by tag, get contact IDs with that tag first
  if (tagFilter) {
    const { data: taggedContactIds } = await supabase
      .from("contact_tags")
      .select("*")
      .eq("tag_id", tagFilter);

    const ids = taggedContactIds?.map((ct) => ct.contact_id) ?? [];
    if (ids.length === 0) {
      // No contacts with this tag — return empty
      const { data: allTags } = await supabase
        .from("tags")
        .select("*")
        .order("name");
      return (
        <div>
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold">Contacts</h1>
            <div className="flex gap-2">
              <CsvImport />
              <Link href="/contacts/new">
                <Button>Add contact</Button>
              </Link>
            </div>
          </div>
          <ContactTable
            contacts={[]}
            totalCount={0}
            page={page}
            search={search}
            tagFilter={tagFilter}
            allTags={allTags ?? []}
          />
        </div>
      );
    }
    query = query.in("id", ids);
  }

  query = query.order("created_at", { ascending: false }).range(from, to);

  const [{ data: contacts, count }, { data: allTags }] = await Promise.all([
    query,
    supabase.from("tags").select("*").order("name"),
  ]);

  // Fetch tags for the returned contacts
  const contactIds = contacts?.map((c) => c.id) ?? [];
  let contactsWithTags: Array<
    NonNullable<typeof contacts>[number] & {
      tags: NonNullable<typeof allTags>;
    }
  > = [];

  if (contactIds.length > 0) {
    const { data: contactTagRows } = await supabase
      .from("contact_tags")
      .select("*")
      .in("contact_id", contactIds);

    const tagMap = new Map<string, string[]>();
    contactTagRows?.forEach((ct) => {
      const existing = tagMap.get(ct.contact_id) ?? [];
      existing.push(ct.tag_id);
      tagMap.set(ct.contact_id, existing);
    });

    const tagsById = new Map(allTags?.map((t) => [t.id, t]));

    contactsWithTags = (contacts ?? []).map((contact) => ({
      ...contact,
      tags: (tagMap.get(contact.id) ?? [])
        .map((tagId) => tagsById.get(tagId))
        .filter(Boolean) as NonNullable<typeof allTags>,
    }));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Contacts</h1>
        <div className="flex gap-2">
          <CsvImport />
          <Link href="/contacts/new">
            <Button>Add contact</Button>
          </Link>
        </div>
      </div>
      <ContactTable
        contacts={contactsWithTags}
        totalCount={count ?? 0}
        page={page}
        search={search}
        tagFilter={tagFilter}
        allTags={allTags ?? []}
      />
    </div>
  );
}
