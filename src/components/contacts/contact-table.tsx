"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { cn, displayName, relativeDate, formatStatus } from "@/lib/utils";
import type { Database } from "@/lib/supabase/types";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Tag = Database["public"]["Tables"]["tags"]["Row"];

interface ContactWithTags extends Contact {
  tags: Tag[];
}

interface ContactTableProps {
  contacts: ContactWithTags[];
  totalCount: number;
  page: number;
  search: string;
  tagFilter: string;
  allTags: Tag[];
}

const PAGE_SIZE = 50;

export function ContactTable({
  contacts,
  totalCount,
  page,
  search,
  tagFilter,
  allTags,
}: ContactTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(search);
  const supabase = createClient();

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  function updateParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    });
    router.push(`/contacts?${params.toString()}`);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    updateParams({ search: searchInput, page: "" });
  }

  async function handleRemoveTag(contactId: string, tagId: string, tagName: string) {
    const { error } = await supabase
      .from("contact_tags")
      .delete()
      .eq("contact_id", contactId)
      .eq("tag_id", tagId);
    if (error) {
      toast.error(`Failed to remove tag "${tagName}"`);
      return;
    }
    toast.success(`Removed "${tagName}"`);
    router.refresh();
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete ${name}?`)) return;
    const { error } = await supabase.from("contacts").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete contact");
      return;
    }
    toast.success("Contact deleted");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <Input
            placeholder="Search contacts..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="max-w-sm"
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
          {search && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearchInput("");
                updateParams({ search: "", page: "" });
              }}
            >
              Clear
            </Button>
          )}
        </form>
        <select
          value={tagFilter}
          onChange={(e) => updateParams({ tag: e.target.value, page: "" })}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        >
          <option value="">All tags</option>
          {allTags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Organization</TableHead>
              <TableHead>Job Title</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Follow-up</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                  No contacts found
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
                    {contact.email}
                  </TableCell>
                  <TableCell>{contact.organization}</TableCell>
                  <TableCell>{contact.role}</TableCell>
                  <TableCell>
                    {contact.status && (
                      <Badge variant="outline" className="text-xs">
                        {formatStatus(contact.status)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {contact.next_followup_at && (() => {
                      const { label, overdue } = relativeDate(contact.next_followup_at);
                      return (
                        <span
                          className={cn(
                            "text-xs",
                            overdue
                              ? "text-red-600 font-medium"
                              : "text-muted-foreground"
                          )}
                        >
                          {label}
                        </span>
                      );
                    })()}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {contact.tags.map((tag) => (
                        <Badge
                          key={tag.id}
                          variant="secondary"
                          style={
                            tag.color
                              ? {
                                  backgroundColor: `${tag.color}20`,
                                  color: tag.color,
                                  borderColor: `${tag.color}40`,
                                }
                              : undefined
                          }
                          className="text-xs group/tag inline-flex items-center gap-1 cursor-default"
                        >
                          {tag.name}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveTag(contact.id, tag.id, tag.name);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 transition-opacity leading-none text-current/50 hover:text-red-500 font-semibold"
                          >
                            &times;
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Link href={`/contacts/${contact.id}/edit`}>
                        <Button variant="ghost" size="sm">
                          Edit
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleDelete(
                            contact.id,
                            displayName(contact)
                          )
                        }
                        className="text-destructive hover:text-destructive"
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {totalCount} contact{totalCount !== 1 ? "s" : ""}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => updateParams({ page: String(page - 1) })}
            >
              Previous
            </Button>
            <span className="flex items-center px-2 text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => updateParams({ page: String(page + 1) })}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
