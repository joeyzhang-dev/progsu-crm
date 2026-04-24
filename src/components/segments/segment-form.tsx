"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { FilterBuilder } from "@/components/segments/filter-builder";
import { StaticContactPicker } from "@/components/segments/static-contact-picker";
import type { Database } from "@/lib/supabase/types";
import type {
  SegmentType,
  FilterDefinition,
} from "@/lib/segments";

type Segment = Database["public"]["Tables"]["segments"]["Row"];
type Tag = Database["public"]["Tables"]["tags"]["Row"];
type Contact = Database["public"]["Tables"]["contacts"]["Row"];

interface SegmentFormProps {
  segment?: Segment;
  allTags: Tag[];
  initialContacts?: Contact[];
}

const defaultFilter: FilterDefinition = {
  match: "all",
  conditions: [{ field: "email", operator: "contains", value: "" }],
};

export function SegmentForm({
  segment,
  allTags,
  initialContacts,
}: SegmentFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const isEditing = !!segment;

  const [name, setName] = useState(segment?.name ?? "");
  const [description, setDescription] = useState(segment?.description ?? "");
  const [type, setType] = useState<SegmentType>(
    (segment?.type as SegmentType) ?? "dynamic"
  );
  const [filterDef, setFilterDef] = useState<FilterDefinition>(
    (segment?.filter_definition as unknown as FilterDefinition) ?? defaultFilter
  );
  const [selectedContacts, setSelectedContacts] = useState<Contact[]>(
    initialContacts ?? []
  );
  const [loading, setLoading] = useState(false);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);

  async function handlePreview() {
    setPreviewing(true);
    try {
      const res = await fetch("/api/segments/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filterDef),
      });
      const data = await res.json();
      setPreviewCount(data.count ?? 0);
    } catch {
      toast.error("Failed to preview segment");
    }
    setPreviewing(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Segment name is required");
      return;
    }
    if (
      type === "dynamic" &&
      filterDef.conditions.length === 0
    ) {
      toast.error("Add at least one filter condition");
      return;
    }
    if (type === "static" && selectedContacts.length === 0) {
      toast.error("Add at least one contact");
      return;
    }

    setLoading(true);

    const segmentData = {
      name: name.trim(),
      description: description.trim() || null,
      type,
      filter_definition: type === "dynamic" ? (filterDef as unknown as Database["public"]["Tables"]["segments"]["Insert"]["filter_definition"]) : null,
    };

    if (isEditing) {
      const { error } = await supabase
        .from("segments")
        .update(segmentData)
        .eq("id", segment.id);

      if (error) {
        toast.error("Failed to update segment");
        setLoading(false);
        return;
      }

      if (type === "static") {
        // Replace all contacts in the static segment
        await supabase
          .from("segment_contacts")
          .delete()
          .eq("segment_id", segment.id);

        if (selectedContacts.length > 0) {
          await supabase.from("segment_contacts").insert(
            selectedContacts.map((c) => ({
              segment_id: segment.id,
              contact_id: c.id,
            }))
          );
        }
      }

      toast.success("Segment updated");
      router.push(`/segments/${segment.id}`);
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: newSegment, error } = await supabase
        .from("segments")
        .insert({ ...segmentData, created_by: user?.id ?? null })
        .select()
        .single();

      if (error) {
        toast.error("Failed to create segment");
        setLoading(false);
        return;
      }

      if (type === "static" && selectedContacts.length > 0) {
        await supabase.from("segment_contacts").insert(
          selectedContacts.map((c) => ({
            segment_id: newSegment.id,
            contact_id: c.id,
          }))
        );
      }

      toast.success("Segment created");
      router.push(`/segments/${newSegment.id}`);
    }

    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Gold Sponsors, Bay Area Alumni"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="Optional description..."
        />
      </div>

      <div className="space-y-2">
        <Label>Type</Label>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setType("dynamic")}
            className={`flex-1 rounded-md border-2 p-4 text-left transition-colors ${
              type === "dynamic"
                ? "border-primary bg-primary/5"
                : "border-muted hover:border-muted-foreground/25"
            }`}
          >
            <p className="font-medium">Dynamic</p>
            <p className="text-sm text-muted-foreground mt-1">
              Auto-updates based on filter rules
            </p>
          </button>
          <button
            type="button"
            onClick={() => setType("static")}
            className={`flex-1 rounded-md border-2 p-4 text-left transition-colors ${
              type === "static"
                ? "border-primary bg-primary/5"
                : "border-muted hover:border-muted-foreground/25"
            }`}
          >
            <p className="font-medium">Static</p>
            <p className="text-sm text-muted-foreground mt-1">
              Hand-picked list of contacts
            </p>
          </button>
        </div>
      </div>

      {type === "dynamic" ? (
        <div className="space-y-3">
          <Label>Filters</Label>
          <FilterBuilder
            value={filterDef}
            onChange={(fd) => {
              setFilterDef(fd);
              setPreviewCount(null);
            }}
            allTags={allTags}
          />
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePreview}
              disabled={previewing || filterDef.conditions.length === 0}
            >
              {previewing ? "Counting..." : "Preview count"}
            </Button>
            {previewCount !== null && (
              <span className="text-sm text-muted-foreground">
                {previewCount} contact{previewCount !== 1 ? "s" : ""} match
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label>Contacts</Label>
          <StaticContactPicker
            selectedContacts={selectedContacts}
            onChange={setSelectedContacts}
          />
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={loading}>
          {loading
            ? isEditing
              ? "Saving..."
              : "Creating..."
            : isEditing
              ? "Save changes"
              : "Create segment"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
