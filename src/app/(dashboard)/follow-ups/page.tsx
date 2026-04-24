import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { cn, displayName, relativeDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type FollowUp = {
  contact_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization: string | null;
  owner: string | null;
  next_followup_at: string | null;
  next_step: string | null;
  status: string | null;
  last_interaction_at: string | null;
  relationship_score: number | null;
  tags: string[] | null;
};

export default async function FollowUpsPage() {
  const supabase = await createClient();

  // Cast: followups_due_this_week is a view not yet in the generated Database type.
  const { data, error } = await (
    supabase as unknown as {
      from: (view: string) => {
        select: (cols: string) => {
          order: (
            col: string,
            opts: { ascending: boolean; nullsFirst: boolean }
          ) => Promise<{ data: FollowUp[] | null; error: { message: string } | null }>;
        };
      };
    }
  )
    .from("followups_due_this_week")
    .select("*")
    .order("next_followup_at", { ascending: true, nullsFirst: false });

  const followups: FollowUp[] = data ?? [];
  const now = Date.now();
  const overdueCount = followups.filter(
    (f) => f.next_followup_at && new Date(f.next_followup_at).getTime() < now
  ).length;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Follow-ups</h1>
        <p className="text-muted-foreground">
          {followups.length} contact{followups.length !== 1 ? "s" : ""} due within 7 days
          {overdueCount > 0 && (
            <span className="text-red-600 font-medium ml-2">
              · {overdueCount} overdue
            </span>
          )}
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 mb-6">
          Failed to load follow-ups: {error.message}
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Contact</TableHead>
              <TableHead>Organization</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Next step</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Tags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {followups.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-8"
                >
                  Nothing due this week. Nice work.
                </TableCell>
              </TableRow>
            ) : (
              followups.map((f) => {
                const due = f.next_followup_at
                  ? new Date(f.next_followup_at)
                  : null;
                const isOverdue = due && due.getTime() < now;
                const name = displayName({
                  first_name: f.first_name,
                  last_name: f.last_name,
                  email: f.email,
                });
                return (
                  <TableRow key={f.contact_id}>
                    <TableCell>
                      <Link
                        href={`/contacts/${f.contact_id}`}
                        className="font-medium hover:underline"
                      >
                        {name}
                      </Link>
                    </TableCell>
                    <TableCell>{f.organization ?? "—"}</TableCell>
                    <TableCell>{f.owner ?? "—"}</TableCell>
                    <TableCell className="text-sm max-w-xs truncate">
                      {f.next_step ?? "—"}
                    </TableCell>
                    <TableCell>
                      {f.next_followup_at ? (
                        <span
                          className={cn(
                            "text-xs",
                            isOverdue
                              ? "text-red-600 font-medium"
                              : "text-muted-foreground"
                          )}
                        >
                          {relativeDate(f.next_followup_at).label}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {f.status && (
                        <Badge variant="outline" className="capitalize text-xs">
                          {f.status}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {f.relationship_score ?? "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(f.tags ?? []).map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="text-xs"
                          >
                            {tag}
                          </Badge>
                        ))}
                      </div>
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
