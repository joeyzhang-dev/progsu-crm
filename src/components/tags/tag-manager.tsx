"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TagBadge } from "@/components/tags/tag-badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import type { Database } from "@/lib/supabase/types";

type Tag = Database["public"]["Tables"]["tags"]["Row"];

interface TagWithCount extends Tag {
  contactCount: number;
}

const TAG_COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

interface TagManagerProps {
  tags: TagWithCount[];
}

export function TagManager({ tags }: TagManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagWithCount | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(TAG_COLORS[0]);
  const [loading, setLoading] = useState(false);

  function openCreate() {
    setEditingTag(null);
    setName("");
    setColor(TAG_COLORS[0]);
    setOpen(true);
  }

  function openEdit(tag: TagWithCount) {
    setEditingTag(tag);
    setName(tag.name);
    setColor(tag.color || TAG_COLORS[0]);
    setOpen(true);
  }

  async function handleSave() {
    if (!name.trim()) return;
    setLoading(true);

    if (editingTag) {
      const { error } = await supabase
        .from("tags")
        .update({ name: name.trim(), color })
        .eq("id", editingTag.id);
      if (error) {
        toast.error("Failed to update tag");
        setLoading(false);
        return;
      }
      toast.success("Tag updated");
    } else {
      const { error } = await supabase
        .from("tags")
        .insert({ name: name.trim(), color });
      if (error) {
        toast.error(
          error.code === "23505" ? "Tag name already exists" : "Failed to create tag"
        );
        setLoading(false);
        return;
      }
      toast.success("Tag created");
    }

    setLoading(false);
    setOpen(false);
    router.refresh();
  }

  async function handleDelete(tag: TagWithCount) {
    if (!confirm(`Delete tag "${tag.name}"? It will be removed from all contacts.`))
      return;
    const { error } = await supabase.from("tags").delete().eq("id", tag.id);
    if (error) {
      toast.error("Failed to delete tag");
      return;
    }
    toast.success("Tag deleted");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button onClick={openCreate} />}>
            Create tag
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingTag ? "Edit tag" : "Create tag"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="tag-name">Name</Label>
                <Input
                  id="tag-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Gold Sponsor"
                />
              </div>
              <div className="space-y-2">
                <Label>Color</Label>
                <div className="flex gap-2">
                  {TAG_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      className="h-8 w-8 rounded-full border-2 transition-transform"
                      style={{
                        backgroundColor: c,
                        borderColor: color === c ? "black" : "transparent",
                        transform: color === c ? "scale(1.15)" : "scale(1)",
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2">
                  <Label>Preview</Label>
                  <div className="mt-1">
                    <TagBadge name={name || "Tag name"} color={color} />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSave} disabled={loading || !name.trim()}>
                  {loading ? "Saving..." : editingTag ? "Save" : "Create"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tag</TableHead>
              <TableHead>Contacts</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tags.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-center text-muted-foreground py-8"
                >
                  No tags yet. Create one to get started.
                </TableCell>
              </TableRow>
            ) : (
              tags.map((tag) => (
                <TableRow key={tag.id}>
                  <TableCell>
                    <TagBadge name={tag.name} color={tag.color} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {tag.contactCount} contact{tag.contactCount !== 1 ? "s" : ""}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(tag)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(tag)}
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
    </div>
  );
}
