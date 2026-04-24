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

type Contact = Database["public"]["Tables"]["contacts"]["Row"];

interface ContactFormProps {
  contact?: Contact;
}

const STATUS_OPTIONS = [
  { value: "", label: "Select status..." },
  { value: "lead", label: "Lead" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "churned", label: "Churned" },
];

export function ContactForm({ contact }: ContactFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const isEditing = !!contact;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      first_name: (formData.get("first_name") as string) || null,
      last_name: (formData.get("last_name") as string) || null,
      email: (formData.get("email") as string) || null,
      phone: (formData.get("phone") as string) || null,
      organization: (formData.get("organization") as string) || null,
      role: (formData.get("role") as string) || null,
      source: (formData.get("source") as string) || null,
      notes: (formData.get("notes") as string) || null,
      owner: (formData.get("owner") as string) || null,
      status: (formData.get("status") as string) || null,
      linkedin_url: (formData.get("linkedin_url") as string) || null,
      next_followup_at: (formData.get("next_followup_at") as string)
        ? new Date(
            formData.get("next_followup_at") as string
          ).toISOString()
        : null,
      next_step: (formData.get("next_step") as string) || null,
    };

    if (!data.first_name && !data.last_name && !data.email) {
      toast.error("Provide at least a name or email");
      setLoading(false);
      return;
    }

    if (isEditing) {
      const { error } = await supabase
        .from("contacts")
        .update(data)
        .eq("id", contact.id);
      if (error) {
        toast.error("Failed to update contact");
        setLoading(false);
        return;
      }
      toast.success("Contact updated");
      router.push(`/contacts/${contact.id}`);
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: newContact, error } = await supabase
        .from("contacts")
        .insert({ ...data, created_by: user?.id ?? null })
        .select()
        .single();
      if (error) {
        toast.error("Failed to create contact");
        setLoading(false);
        return;
      }
      toast.success("Contact created");
      router.push(`/contacts/${newContact.id}`);
    }

    router.refresh();
  }

  // Format next_followup_at for datetime-local input
  const followupDefault = contact?.next_followup_at
    ? new Date(contact.next_followup_at).toISOString().slice(0, 16)
    : "";

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-lg">
      {/* Basic info */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="first_name">First name</Label>
            <Input
              id="first_name"
              name="first_name"
              defaultValue={contact?.first_name ?? ""}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="last_name">Last name</Label>
            <Input
              id="last_name"
              name="last_name"
              defaultValue={contact?.last_name ?? ""}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={contact?.email ?? ""}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+15551234567"
            defaultValue={contact?.phone ?? ""}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="organization">Organization</Label>
          <Input
            id="organization"
            name="organization"
            defaultValue={contact?.organization ?? ""}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="role">Job Title</Label>
            <Input
              id="role"
              name="role"
              placeholder="e.g. Software Engineer, CTO, Data Scientist"
              defaultValue={contact?.role ?? ""}
            />
            <p className="text-xs text-muted-foreground">
              Their professional job title. Use tags for CRM categories like
              sponsor, mentor, or alumni.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="source">Source</Label>
            <Input
              id="source"
              name="source"
              placeholder="e.g. hackathon 2026, referral"
              defaultValue={contact?.source ?? ""}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="notes">Notes</Label>
          <Textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={contact?.notes ?? ""}
          />
        </div>
      </div>

      {/* Outreach section */}
      <div className="border-t pt-6 space-y-4">
        <h2 className="text-base font-semibold">Outreach</h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="owner">Owner</Label>
            <Input
              id="owner"
              name="owner"
              placeholder="Who owns this relationship"
              defaultValue={contact?.owner ?? ""}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              defaultValue={contact?.status ?? ""}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="linkedin_url">LinkedIn URL</Label>
          <Input
            id="linkedin_url"
            name="linkedin_url"
            type="url"
            placeholder="https://linkedin.com/in/..."
            defaultValue={contact?.linkedin_url ?? ""}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="next_followup_at">Next follow-up</Label>
            <Input
              id="next_followup_at"
              name="next_followup_at"
              type="datetime-local"
              defaultValue={followupDefault}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="next_step">Next step</Label>
            <Input
              id="next_step"
              name="next_step"
              placeholder="What's the next action?"
              defaultValue={contact?.next_step ?? ""}
            />
          </div>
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
              : "Create contact"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
