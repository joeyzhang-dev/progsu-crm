import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function CompaniesPage() {
  const supabase = await createClient();

  const { data: contacts } = await supabase
    .from("contacts")
    .select("id, organization, role");

  // Group by organization
  const orgMap = new Map<
    string,
    { count: number; roles: Map<string, number> }
  >();
  for (const c of contacts ?? []) {
    const org = c.organization?.trim();
    if (!org) continue;
    const existing = orgMap.get(org) ?? {
      count: 0,
      roles: new Map<string, number>(),
    };
    existing.count++;
    if (c.role) {
      const roleLower = c.role.toLowerCase();
      existing.roles.set(roleLower, (existing.roles.get(roleLower) ?? 0) + 1);
    }
    orgMap.set(org, existing);
  }

  const companies = [...orgMap.entries()]
    .sort((a, b) => b[1].count - a[1].count);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Companies</h1>
        <span className="text-sm text-muted-foreground">
          {companies.length} organization{companies.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Organization</TableHead>
              <TableHead>Contacts</TableHead>
              <TableHead>Notable Roles</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-center text-muted-foreground py-8"
                >
                  No organizations found. Add organization names to your
                  contacts to see them here.
                </TableCell>
              </TableRow>
            ) : (
              companies.map(([org, { count, roles }]) => {
                const roleLabels = [...roles.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 4)
                  .map(([role, n]) => `${n} ${role}${n > 1 ? "s" : ""}`)
                  .join(", ");

                return (
                  <TableRow key={org}>
                    <TableCell>
                      <Link
                        href={`/companies/${encodeURIComponent(org)}`}
                        className="font-medium hover:underline"
                      >
                        {org}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {count} contact{count !== 1 ? "s" : ""}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {roleLabels || "\u2014"}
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
