"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/utils";
import type { Database } from "@/lib/supabase/types";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];

interface StaticContactPickerProps {
  selectedContacts: Contact[];
  onChange: (contacts: Contact[]) => void;
}

export function StaticContactPicker({
  selectedContacts,
  onChange,
}: StaticContactPickerProps) {
  const supabase = createClient();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Contact[]>([]);
  const [searching, setSearching] = useState(false);

  const selectedIds = new Set(selectedContacts.map((c) => c.id));

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);

    const search = `%${query.trim()}%`;
    const { data } = await supabase
      .from("contacts")
      .select("*")
      .or(
        `first_name.ilike.${search},last_name.ilike.${search},email.ilike.${search},organization.ilike.${search}`
      )
      .limit(20);

    setResults(data ?? []);
    setSearching(false);
  }

  function addContact(contact: Contact) {
    if (!selectedIds.has(contact.id)) {
      onChange([...selectedContacts, contact]);
    }
  }

  function removeContact(id: string) {
    onChange(selectedContacts.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search contacts to add..."
          className="flex-1"
        />
        <Button type="submit" variant="secondary" disabled={searching}>
          {searching ? "Searching..." : "Search"}
        </Button>
      </form>

      {results.length > 0 && (
        <div className="rounded-md border max-h-48 overflow-y-auto">
          {results.map((contact) => (
            <div
              key={contact.id}
              className="flex items-center justify-between px-3 py-2 text-sm border-b last:border-b-0"
            >
              <div>
                <span className="font-medium">{displayName(contact)}</span>
                {contact.email && (
                  <span className="text-muted-foreground ml-2">
                    {contact.email}
                  </span>
                )}
              </div>
              {selectedIds.has(contact.id) ? (
                <span className="text-xs text-muted-foreground">Added</span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => addContact(contact)}
                >
                  Add
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {selectedContacts.length > 0 && (
        <div>
          <p className="text-sm font-medium mb-2">
            {selectedContacts.length} contact
            {selectedContacts.length !== 1 ? "s" : ""} selected
          </p>
          <div className="rounded-md border max-h-64 overflow-y-auto">
            {selectedContacts.map((contact) => (
              <div
                key={contact.id}
                className="flex items-center justify-between px-3 py-2 text-sm border-b last:border-b-0"
              >
                <div>
                  <span className="font-medium">{displayName(contact)}</span>
                  {contact.email && (
                    <span className="text-muted-foreground ml-2">
                      {contact.email}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeContact(contact.id)}
                  className="text-destructive hover:text-destructive"
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
