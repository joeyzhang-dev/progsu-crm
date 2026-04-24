"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";
import type { Database } from "@/lib/supabase/types";

type Tag = Database["public"]["Tables"]["tags"]["Row"];

interface ContactTagPickerProps {
  contactId: string;
  allTags: Tag[];
  assignedTagIds: string[];
}

export function ContactTagPicker({
  contactId,
  allTags,
  assignedTagIds,
}: ContactTagPickerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [assigned, setAssigned] = useState(new Set(assignedTagIds));
  const [loading, setLoading] = useState(false);

  async function toggleTag(tagId: string) {
    setLoading(true);
    const isAssigned = assigned.has(tagId);

    if (isAssigned) {
      const { error } = await supabase
        .from("contact_tags")
        .delete()
        .eq("contact_id", contactId)
        .eq("tag_id", tagId);
      if (error) {
        toast.error("Failed to remove tag");
        setLoading(false);
        return;
      }
      const next = new Set(assigned);
      next.delete(tagId);
      setAssigned(next);
    } else {
      const { error } = await supabase
        .from("contact_tags")
        .insert({ contact_id: contactId, tag_id: tagId });
      if (error) {
        toast.error("Failed to add tag");
        setLoading(false);
        return;
      }
      const next = new Set(assigned);
      next.add(tagId);
      setAssigned(next);
    }

    setLoading(false);
    router.refresh();
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        Manage tags
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2" align="start">
        {allTags.length === 0 ? (
          <p className="text-sm text-muted-foreground px-2 py-1">
            No tags created yet
          </p>
        ) : (
          <div className="space-y-1">
            {allTags.map((tag) => (
              <button
                key={tag.id}
                disabled={loading}
                onClick={() => toggleTag(tag.id)}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted transition-colors"
              >
                <span
                  className="flex h-4 w-4 items-center justify-center rounded border"
                  style={tag.color ? { borderColor: tag.color } : undefined}
                >
                  {assigned.has(tag.id) && "✓"}
                </span>
                <span
                  style={tag.color ? { color: tag.color } : undefined}
                  className="font-medium"
                >
                  {tag.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
