import { createClient } from "@/lib/supabase/server";
import { SegmentForm } from "@/components/segments/segment-form";

export default async function NewSegmentPage() {
  const supabase = await createClient();
  const { data: allTags } = await supabase.from("tags").select("*").order("name");

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">New segment</h1>
      <SegmentForm allTags={allTags ?? []} />
    </div>
  );
}
