import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SegmentForm } from "@/components/segments/segment-form";

export default async function EditSegmentPage({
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

  const { data: allTags } = await supabase.from("tags").select("*").order("name");

  // For static segments, load the existing contacts
  let initialContacts = undefined;
  if (segment.type === "static") {
    const { data: scRows } = await supabase
      .from("segment_contacts")
      .select("contact_id")
      .eq("segment_id", id);

    const contactIds = (scRows ?? []).map((r) => r.contact_id);
    if (contactIds.length > 0) {
      const { data } = await supabase
        .from("contacts")
        .select("*")
        .in("id", contactIds);
      initialContacts = data ?? [];
    } else {
      initialContacts = [];
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Edit segment</h1>
      <SegmentForm
        segment={segment}
        allTags={allTags ?? []}
        initialContacts={initialContacts}
      />
    </div>
  );
}
