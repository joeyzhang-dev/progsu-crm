import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { queryDynamicSegment, type FilterDefinition } from "@/lib/segments";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function SegmentsPage() {
  const supabase = await createClient();

  const { data: segments } = await supabase
    .from("segments")
    .select("*")
    .order("created_at", { ascending: false });

  // Get contact counts for each segment
  const segmentIds = (segments ?? []).filter((s) => s.type === "static").map((s) => s.id);

  const { data: staticCounts } = segmentIds.length > 0
    ? await supabase
        .from("segment_contacts")
        .select("segment_id")
        .in("segment_id", segmentIds)
    : { data: [] };

  const staticCountMap = new Map<string, number>();
  (staticCounts ?? []).forEach((row) => {
    staticCountMap.set(row.segment_id, (staticCountMap.get(row.segment_id) ?? 0) + 1);
  });

  // Count dynamic segments
  const dynamicCounts = new Map<string, number>();
  for (const segment of (segments ?? []).filter((s) => s.type === "dynamic")) {
    if (segment.filter_definition) {
      const { count } = await queryDynamicSegment(
        supabase,
        segment.filter_definition as unknown as FilterDefinition,
        { count_only: true }
      );
      dynamicCounts.set(segment.id, count);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Segments</h1>
        <Link href="/segments/new">
          <Button>Create segment</Button>
        </Link>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Contacts</TableHead>
              <TableHead>Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(segments ?? []).length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center text-muted-foreground py-8"
                >
                  No segments yet. Create one to get started.
                </TableCell>
              </TableRow>
            ) : (
              (segments ?? []).map((segment) => {
                const count =
                  segment.type === "static"
                    ? staticCountMap.get(segment.id) ?? 0
                    : dynamicCounts.get(segment.id) ?? 0;

                return (
                  <TableRow key={segment.id}>
                    <TableCell>
                      <Link
                        href={`/segments/${segment.id}`}
                        className="font-medium hover:underline"
                      >
                        {segment.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {segment.type === "dynamic" ? "Dynamic" : "Static"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {count} contact{count !== 1 ? "s" : ""}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {segment.description || "—"}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
