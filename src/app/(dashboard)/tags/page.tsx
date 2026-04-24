import { createClient } from "@/lib/supabase/server";
import { TagManager } from "@/components/tags/tag-manager";

export default async function TagsPage() {
  const supabase = await createClient();

  const { data: tags } = await supabase
    .from("tags")
    .select("*")
    .order("name");

  // Get usage counts
  const { data: tagCounts } = await supabase
    .from("contact_tags")
    .select("*");

  const countMap = new Map<string, number>();
  tagCounts?.forEach((ct) => {
    countMap.set(ct.tag_id, (countMap.get(ct.tag_id) ?? 0) + 1);
  });

  const tagsWithCounts = (tags ?? []).map((tag) => ({
    ...tag,
    contactCount: countMap.get(tag.id) ?? 0,
  }));

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Tags</h1>
      <TagManager tags={tagsWithCounts} />
    </div>
  );
}
