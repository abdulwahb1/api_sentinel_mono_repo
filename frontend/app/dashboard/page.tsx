"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Activity,
  ArrowRight,
  Bug,
  FlaskConical,
  Globe,
  Layers,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { HistoryItem, HistoryListResponse } from "@/lib/api/types";
import {
  aggregateSeverity,
  computeTotals,
  formatRelativeDate,
  recentScanTrend,
  scansByDay,
  uniqueTargets,
} from "@/lib/dashboard-stats";
import {
  ScanActivityChart,
  SeverityPieChart,
  TestVolumeChart,
  VulnTrendChart,
} from "@/components/dashboard/dashboard-charts";
import { SeverityBadges } from "@/components/shared/severity-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const { data } = await apiFetchJson<HistoryListResponse>(
          "/api/history?limit=50",
        );
        if (!cancelled) {
          setItems(data.items ?? []);
          setTotal(data.total ?? 0);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Failed to load dashboard data.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const totals = useMemo(() => computeTotals(items), [items]);
  const severityData = useMemo(() => aggregateSeverity(items), [items]);
  const activityData = useMemo(() => scansByDay(items), [items]);
  const trendData = useMemo(() => recentScanTrend(items), [items]);
  const targets = useMemo(() => uniqueTargets(items), [items]);
  const recentItems = useMemo(() => items.slice(0, 6), [items]);

  const passRate =
    totals.scans > 0
      ? Math.round((totals.cleanScans / totals.scans) * 100)
      : 0;

  return (
    <div className="flex-1 overflow-y-auto py-6">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-primary">Security overview</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Dashboard
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">
              Track scans, vulnerabilities, and test coverage across your APIs.
            </p>
          </div>
          <Button asChild size="lg" className="shrink-0 gap-2">
            <Link href="/dashboard/upload-api">
              <Upload className="size-4" />
              Run new scan
            </Link>
          </Button>
        </section>

        {loading && <DashboardSkeleton />}

        {!loading && error && (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent className="py-6 text-sm text-destructive">
              {error}
            </CardContent>
          </Card>
        )}

        {!loading && !error && items.length === 0 && <EmptyDashboard />}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                icon={Activity}
                label="Total scans"
                value={String(total)}
                hint={`${totals.scans} loaded`}
                accent="from-blue-500/15 to-blue-500/5 text-blue-700 dark:text-blue-300"
              />
              <StatCard
                icon={Bug}
                label="Vulnerabilities found"
                value={String(totals.vulnerabilities)}
                hint={`${passRate}% clean scans`}
                accent={
                  totals.vulnerabilities > 0
                    ? "from-red-500/15 to-red-500/5 text-red-700 dark:text-red-300"
                    : "from-emerald-500/15 to-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                }
              />
              <StatCard
                icon={Layers}
                label="Endpoints tested"
                value={String(totals.endpoints)}
                hint={`${targets} unique target${targets === 1 ? "" : "s"}`}
                accent="from-violet-500/15 to-violet-500/5 text-violet-700 dark:text-violet-300"
              />
              <StatCard
                icon={FlaskConical}
                label="Test cases executed"
                value={String(totals.testCases)}
                hint="Across all runs"
                accent="from-cyan-500/15 to-cyan-500/5 text-cyan-700 dark:text-cyan-300"
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Scan activity</CardTitle>
                  <CardDescription>
                    Scans and vulnerabilities over the last 14 days
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ScanActivityChart data={activityData} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Severity mix</CardTitle>
                  <CardDescription>
                    All findings across your scan history
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <SeverityPieChart data={severityData} />
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Vulnerability trend</CardTitle>
                  <CardDescription>
                    Issues found in your most recent scans
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <VulnTrendChart data={trendData} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Test coverage</CardTitle>
                  <CardDescription>
                    Endpoints and test cases per recent scan
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <TestVolumeChart data={trendData} />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base">Recent scans</CardTitle>
                  <CardDescription>
                    Latest security test runs — open any report for details
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/history">
                    View all
                    <ArrowRight className="ml-1 size-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 font-medium">Target</th>
                        <th className="px-4 py-3 font-medium">Endpoints</th>
                        <th className="px-4 py-3 font-medium">Tests</th>
                        <th className="px-4 py-3 font-medium">Issues</th>
                        <th className="px-4 py-3 font-medium">Severity</th>
                        <th className="px-4 py-3 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {recentItems.map((item) => (
                        <tr
                          key={item.id}
                          className="border-b last:border-b-0 hover:bg-muted/20"
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            {formatRelativeDate(item.created_at)}
                          </td>
                          <td className="max-w-[200px] truncate px-4 py-3">
                            {item.target_base_url || "—"}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {item.endpoints_total}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {item.test_cases_total}
                          </td>
                          <td className="px-4 py-3">
                            {item.vulnerabilities_total === 0 ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600">
                                <ShieldCheck className="size-3.5" />
                                Clean
                              </span>
                            ) : (
                              <span className="font-medium text-red-600 tabular-nums">
                                {item.vulnerabilities_total}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <SeverityBadges counts={item.severity_counts} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button asChild variant="ghost" size="sm">
                              <Link href={`/dashboard/history/${item.id}`}>
                                Report
                              </Link>
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint: string;
  accent: string;
}) {
  return (
    <Card
      className={cn(
        "overflow-hidden border-0 bg-gradient-to-br shadow-sm ring-1 ring-black/5 dark:ring-white/10",
        accent,
      )}
    >
      <CardContent className="flex items-start gap-3 p-5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background/70 shadow-sm">
          <Icon className="size-5" />
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide opacity-70">
            {label}
          </p>
          <p className="mt-0.5 text-3xl font-bold tabular-nums">{value}</p>
          <p className="mt-1 text-xs opacity-70">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyDashboard() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Globe className="size-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No scans yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Upload an API spec, pick endpoints, and run your first security scan.
            Charts and trends will appear here automatically.
          </p>
        </div>
        <Button asChild size="lg">
          <Link href="/dashboard/upload-api">
            <Upload className="mr-2 size-4" />
            Start your first scan
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-80 rounded-xl bg-muted lg:col-span-2" />
        <div className="h-80 rounded-xl bg-muted" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-72 rounded-xl bg-muted" />
        <div className="h-72 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
