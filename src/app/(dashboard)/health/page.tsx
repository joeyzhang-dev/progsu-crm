import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

type SnapshotRow = {
  id: string;
  taken_at: string;
  metrics: Record<string, number>;
  findings: Record<string, number>;
};

type FindingRow = {
  check_id: string;
  detail: Record<string, unknown>;
  severity: number;
};

const METRIC_LABELS: Record<string, { label: string; suffix?: string; warnBelow?: number; warnAbove?: number }> = {
  attribution_pct_7d:   { label: "Attribution %",           suffix: "%", warnBelow: 85 },
  followup_sla_pct:     { label: "Follow-up SLA %",         suffix: "%", warnBelow: 60 },
  writes_7d:            { label: "Writes (7d)" },
  tag_creation_rate_7d: { label: "New tags (7d)",           warnAbove: 10 },
  total_contacts:       { label: "Contacts" },
  total_interactions:   { label: "Interactions" },
  total_organizations:  { label: "Organizations" },
  total_partnerships:   { label: "Partnerships" },
  active_partnerships:  { label: "Active pipeline" },
};

const FINDING_LABELS: Record<string, { label: string; severity?: "critical" | "warn" | "info" }> = {
  H1_unattributed_writes_7d: { label: "Unattributed writes (7d)", severity: "critical" },
  H2_dup_candidate_contacts: { label: "Duplicate-candidate contacts", severity: "warn" },
  H3_tags_under_2_uses:      { label: "Low-use tags (non-core)", severity: "info" },
  H4_untagged_contacts:      { label: "Untagged contacts", severity: "warn" },
  H5_orphaned_event_contacts:{ label: "Orphaned event_contacts", severity: "critical" },
  H6_interaction_on_churned: { label: "Interactions on churned contacts (30d)", severity: "warn" },
  H7_placeholder_values:     { label: "Placeholder values", severity: "warn" },
  H8_stale_active_contact:   { label: "Stale active contacts (180d)", severity: "warn" },
};

export default async function HealthPage() {
  const supabase = await createClient();

  // quality_snapshot view and hygiene_findings aren't in generated Database types.
  const untyped = supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        order: (
          col: string,
          opts: { ascending: boolean }
        ) => {
          limit: (n: number) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
        };
      };
    };
  };

  const [snapResult, findingsResult, trendResult] = await Promise.all([
    untyped.from("quality_snapshot").select("*").order("taken_at", { ascending: false }).limit(1),
    untyped.from("hygiene_findings").select("*").order("check_id", { ascending: true }).limit(500),
    untyped.from("quality_snapshot").select("*").order("taken_at", { ascending: false }).limit(8),
  ]);

  const latest: SnapshotRow | null = (snapResult.data?.[0] ?? null) as SnapshotRow | null;
  const findings: FindingRow[] = (findingsResult.data ?? []) as FindingRow[];
  const trend: SnapshotRow[] = (trendResult.data ?? []) as SnapshotRow[];

  const findingsByCheck = findings.reduce<Record<string, FindingRow[]>>((acc, f) => {
    if (!acc[f.check_id]) acc[f.check_id] = [];
    acc[f.check_id].push(f);
    return acc;
  }, {});

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Health</h1>
        <p className="text-muted-foreground">
          {latest
            ? `Snapshot taken ${new Date(latest.taken_at).toLocaleString()} · Nightly via pg_cron at 02:00 UTC`
            : "No snapshot yet."}
        </p>
      </div>

      {snapResult.error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 mb-6">
          Failed to load snapshot: {snapResult.error.message}
        </div>
      )}

      {/* Metrics cards */}
      <section className="mb-8">
        <h2 className="text-base font-semibold mb-3">Metrics</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {latest &&
            Object.entries(METRIC_LABELS).map(([key, spec]) => {
              const raw = latest.metrics?.[key];
              const value = raw == null ? "—" : `${raw}${spec.suffix ?? ""}`;
              const isWarn =
                (spec.warnBelow != null && typeof raw === "number" && raw < spec.warnBelow) ||
                (spec.warnAbove != null && typeof raw === "number" && raw > spec.warnAbove);
              return (
                <div
                  key={key}
                  className={cn(
                    "rounded-md border p-3",
                    isWarn && "border-yellow-400 bg-yellow-50"
                  )}
                >
                  <p className="text-xs text-muted-foreground mb-1">{spec.label}</p>
                  <p className={cn("text-xl font-semibold", isWarn && "text-yellow-900")}>
                    {value}
                  </p>
                </div>
              );
            })}
        </div>
      </section>

      {/* Hygiene findings */}
      <section className="mb-8">
        <h2 className="text-base font-semibold mb-3">Hygiene findings</h2>
        {Object.keys(findingsByCheck).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No findings. Clean bill of health.
          </p>
        ) : (
          <div className="space-y-2">
            {Object.entries(findingsByCheck).map(([checkId, rows]) => {
              const spec = FINDING_LABELS[checkId] ?? { label: checkId, severity: "info" as const };
              const sevClass =
                spec.severity === "critical"
                  ? "border-red-300 bg-red-50"
                  : spec.severity === "warn"
                    ? "border-yellow-300 bg-yellow-50"
                    : "border-muted bg-muted/30";
              return (
                <details key={checkId} className={cn("rounded-md border p-3", sevClass)}>
                  <summary className="flex items-center gap-3 cursor-pointer">
                    <span className="font-medium">{spec.label}</span>
                    <Badge variant="outline" className="text-xs">
                      {rows.length}
                    </Badge>
                    {spec.severity === "critical" && (
                      <span className="text-xs font-medium text-red-700">critical</span>
                    )}
                  </summary>
                  <ul className="mt-2 space-y-1 text-xs font-mono text-muted-foreground">
                    {rows.slice(0, 20).map((row, i) => (
                      <li key={i}>{JSON.stringify(row.detail)}</li>
                    ))}
                    {rows.length > 20 && (
                      <li className="italic">… and {rows.length - 20} more</li>
                    )}
                  </ul>
                </details>
              );
            })}
          </div>
        )}
      </section>

      {/* Trend — last 8 snapshots */}
      <section>
        <h2 className="text-base font-semibold mb-3">Recent snapshots</h2>
        {trend.length === 0 ? (
          <p className="text-sm text-muted-foreground">No snapshots yet.</p>
        ) : (
          <div className="rounded-md border divide-y text-sm">
            {trend.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-3 py-2">
                <span className="text-muted-foreground">
                  {new Date(s.taken_at).toLocaleString()}
                </span>
                <span className="text-xs font-mono">
                  {Object.entries(s.metrics ?? {})
                    .filter(([k]) =>
                      ["attribution_pct_7d", "writes_7d", "total_contacts"].includes(k)
                    )
                    .map(([k, v]) => `${k.replace("_pct_7d", "%").replace("_7d", "/7d").replace("total_", "")}=${v}`)
                    .join(" · ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
