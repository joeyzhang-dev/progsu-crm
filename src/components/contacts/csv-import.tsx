"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export function CsvImport() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function handleImport() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Select a CSV file");
      return;
    }

    setLoading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/contacts/import", {
        method: "POST",
        body: formData,
      });
      const result = await res.json();

      if (!res.ok) {
        toast.error(result.error || "Import failed");
        return;
      }

      toast.success(
        `Imported ${result.imported} contacts${result.skipped > 0 ? ` (${result.skipped} skipped)` : ""}${result.errors.length > 0 ? ` with ${result.errors.length} errors` : ""}`
      );
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Import failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        Import CSV
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import contacts from CSV</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Upload a CSV with columns: <code>first_name</code>,{" "}
            <code>last_name</code> (or <code>name</code>/<code>full_name</code>),{" "}
            <code>email</code>, <code>phone</code>, <code>organization</code>,{" "}
            <code>role</code> (job title, e.g. <em>Software Engineer</em>),{" "}
            <code>source</code>, <code>notes</code>. Each row needs at least a
            name or email. Duplicates by email are skipped.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleImport} disabled={loading}>
              {loading ? "Importing..." : "Import"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
