"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import type { Database } from "@/lib/supabase/types";

type Event = Database["public"]["Tables"]["events"]["Row"];

interface EventFormProps {
  event?: Event;
}

const TYPE_OPTIONS = [
  { value: "", label: "Select type..." },
  { value: "hackathon", label: "Hackathon" },
  { value: "workshop", label: "Workshop" },
  { value: "meetup", label: "Meetup" },
  { value: "info_session", label: "Info Session" },
  { value: "career_fair", label: "Career Fair" },
  { value: "social", label: "Social" },
  { value: "other", label: "Other" },
];

export function EventForm({ event }: EventFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const isEditing = !!event;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      name: (formData.get("name") as string) || "",
      description: (formData.get("description") as string) || null,
      type: (formData.get("type") as string) || "other",
      date: (formData.get("date") as string)
        ? new Date(formData.get("date") as string).toISOString()
        : null,
      end_date: (formData.get("end_date") as string)
        ? new Date(formData.get("end_date") as string).toISOString()
        : null,
      location: (formData.get("location") as string) || null,
    };

    if (!data.name) {
      toast.error("Event name is required");
      setLoading(false);
      return;
    }

    if (isEditing) {
      const { error } = await supabase
        .from("events")
        .update(data)
        .eq("id", event.id);
      if (error) {
        toast.error("Failed to update event");
        setLoading(false);
        return;
      }
      toast.success("Event updated");
      router.push(`/events/${event.id}`);
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: newEvent, error } = await supabase
        .from("events")
        .insert({ ...data, created_by: user?.id ?? null })
        .select()
        .single();
      if (error) {
        toast.error("Failed to create event");
        setLoading(false);
        return;
      }
      toast.success("Event created");
      router.push(`/events/${newEvent.id}`);
    }

    router.refresh();
  }

  const dateDefault = event?.date
    ? new Date(event.date).toISOString().slice(0, 16)
    : "";
  const endDateDefault = event?.end_date
    ? new Date(event.end_date).toISOString().slice(0, 16)
    : "";

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-lg">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Event name</Label>
          <Input
            id="name"
            name="name"
            required
            defaultValue={event?.name ?? ""}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={event?.description ?? ""}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="type">Type</Label>
          <select
            id="type"
            name="type"
            defaultValue={event?.type ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="date">Start date</Label>
            <Input
              id="date"
              name="date"
              type="datetime-local"
              defaultValue={dateDefault}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="end_date">End date</Label>
            <Input
              id="end_date"
              name="end_date"
              type="datetime-local"
              defaultValue={endDateDefault}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="location">Location</Label>
          <Input
            id="location"
            name="location"
            defaultValue={event?.location ?? ""}
          />
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={loading}>
          {loading
            ? isEditing
              ? "Saving..."
              : "Creating..."
            : isEditing
              ? "Save changes"
              : "Create event"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
