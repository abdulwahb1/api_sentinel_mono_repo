"use client";

import { useId, useMemo, useState, type ComponentType } from "react";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Globe,
  Layers,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { ReportFinding, ScanReport, SeverityCounts } from "@/lib/api/types";
import { getApiDataRecord } from "@/lib/api/backend";
import { cn } from "@/lib/utils";
import {
  SEVERITY_BAR_COLORS,
  SEVERITY_ORDER,
  SEVERITY_RANK,
  SEVERITY_RING_COLORS,
  SEVERITY_STYLES,
  SeverityBadge,
} from "@/components/shared/severity-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function normalizeScanReport(data: unknown): ScanReport | null {
  const record = getApiDataRecord(data);
  if (!record || typeof record !== "object") {
    return null;
  }

  const body = record as Record<string, unknown>;
  if (body.report && typeof body.report === "object") {
    return body.report as ScanReport;
  }

  if (typeof body.id === "string" || body.summary || body.results) {
    return body as ScanReport;
  }

  return null;
}

type ScanReportViewProps = {
  report: ScanReport;
  showReportId?: boolean;
};

type FindingFilter = "all" | "vulnerabilities";

export function ScanReportView({
  report,
  showReportId = false,
}: ScanReportViewProps) {
  const findingsFilterId = useId();
  const [findingFilter, setFindingFilter] = useState<FindingFilter>("all");

  const summary = report.summary;
  const vulnTotal = summary?.vulnerabilities_total ?? 0;
  const severityCounts = summary?.severity_counts ?? {};
  const riskCounts = summary?.risk_counts ?? {};

  const findings = useMemo(() => {
    const all = report.results?.findings ?? [];
    const filtered =
      findingFilter === "vulnerabilities"
        ? all.filter((finding) => finding.is_vulnerability)
        : all;

    return [...filtered].sort((a, b) => {
      const rankA = SEVERITY_RANK[(a.severity ?? "INFO").toUpperCase()] ?? 99;
      const rankB = SEVERITY_RANK[(b.severity ?? "INFO").toUpperCase()] ?? 99;
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      if (a.is_vulnerability !== b.is_vulnerability) {
        return a.is_vulnerability ? -1 : 1;
      }
      return (a.endpoint ?? "").localeCompare(b.endpoint ?? "");
    });
  }, [report, findingFilter]);

  const scanStatus = getScanStatus(vulnTotal, severityCounts);
  const StatusIcon = scanStatus.icon;

  return (
    <div className="space-y-6">
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border p-6 shadow-sm",
          scanStatus.bannerClass,
        )}
      >
        <div className="pointer-events-none absolute -right-8 -top-8 size-40 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 size-32 rounded-full bg-black/5 blur-2xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <StatusIcon className="size-6 shrink-0" />
              <h2 className="text-xl font-semibold tracking-tight">
                {scanStatus.title}
              </h2>
            </div>
            <p className="max-w-2xl text-sm opacity-90">{scanStatus.subtitle}</p>
            {summary?.target_base_url && (
              <div className="inline-flex items-center gap-2 rounded-full bg-black/10 px-3 py-1 text-xs font-medium backdrop-blur-sm dark:bg-white/10">
                <Globe className="size-3.5" />
                <span className="truncate">{summary.target_base_url}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-1 text-sm sm:items-end">
            {report.created_at && (
              <span className="opacity-80">{formatReportDate(report.created_at)}</span>
            )}
            {showReportId && report.id && (
              <span className="font-mono text-xs opacity-70">{report.id}</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Globe}
          label="Target API"
          value={summary?.target_base_url || "—"}
          accent="from-violet-500/15 to-violet-500/5 text-violet-700 dark:text-violet-300"
          isText
        />
        <MetricCard
          icon={Layers}
          label="Endpoints scanned"
          value={String(summary?.endpoints_total ?? 0)}
          accent="from-blue-500/15 to-blue-500/5 text-blue-700 dark:text-blue-300"
        />
        <MetricCard
          icon={FlaskConical}
          label="Test cases run"
          value={String(summary?.test_cases_total ?? 0)}
          accent="from-cyan-500/15 to-cyan-500/5 text-cyan-700 dark:text-cyan-300"
        />
        <MetricCard
          icon={Bug}
          label="Vulnerabilities"
          value={String(vulnTotal)}
          accent={
            vulnTotal > 0
              ? "from-red-500/20 to-red-500/5 text-red-700 dark:text-red-300"
              : "from-emerald-500/15 to-emerald-500/5 text-emerald-700 dark:text-emerald-300"
          }
          highlight={vulnTotal > 0}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Severity distribution</CardTitle>
            <CardDescription>
              How findings were classified across the scan
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SeverityBar counts={severityCounts} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {SEVERITY_ORDER.map((level) => (
                <div
                  key={level}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-center",
                    SEVERITY_STYLES[level],
                  )}
                >
                  <p className="text-lg font-bold tabular-nums">
                    {severityCounts[level] ?? 0}
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wide opacity-80">
                    {level}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {Object.keys(riskCounts).length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Risk profile</CardTitle>
              <CardDescription>Pre-scan endpoint risk scores</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {Object.entries(riskCounts)
                .sort(([, a], [, b]) => b - a)
                .map(([level, count]) => (
                  <RiskRow key={level} level={level} count={count} total={summary?.endpoints_total ?? 1} />
                ))}
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Findings</CardTitle>
            <CardDescription>
              {findings.length} result{findings.length === 1 ? "" : "s"}
              {findingFilter === "vulnerabilities" ? " · vulnerabilities only" : ""}
            </CardDescription>
          </div>
          <Tabs
            value={findingFilter}
            onValueChange={(value) => setFindingFilter(value as FindingFilter)}
          >
            <TabsList id={findingsFilterId}>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="vulnerabilities">Vulnerabilities</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {findings.length === 0 ? (
            <EmptyFindings filter={findingFilter} vulnTotal={vulnTotal} />
          ) : (
            <div className="space-y-3">
              {findings.map((finding, index) => (
                <FindingCard
                  key={`${finding.endpoint}-${finding.attack_type}-${index}`}
                  finding={finding}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function getScanStatus(vulnTotal: number, counts: SeverityCounts) {
  const critical = counts.CRITICAL ?? 0;
  const high = counts.HIGH ?? 0;

  if (vulnTotal === 0) {
    return {
      title: "Scan complete — no vulnerabilities detected",
      subtitle:
        "All test cases finished. Review informational findings below for coverage details.",
      icon: ShieldCheck,
      bannerClass:
        "border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-emerald-50/80 to-teal-50 text-emerald-950 dark:border-emerald-900 dark:from-emerald-950/40 dark:via-emerald-950/20 dark:to-teal-950/30 dark:text-emerald-50",
    };
  }

  if (critical > 0 || high > 0) {
    return {
      title: `${vulnTotal} vulnerabilit${vulnTotal === 1 ? "y" : "ies"} found`,
      subtitle: `Immediate attention recommended — ${critical} critical and ${high} high severity issue${critical + high === 1 ? "" : "s"} detected.`,
      icon: ShieldAlert,
      bannerClass:
        "border-red-200/80 bg-gradient-to-br from-red-50 via-orange-50/90 to-amber-50 text-red-950 dark:border-red-900 dark:from-red-950/50 dark:via-orange-950/30 dark:to-amber-950/20 dark:text-red-50",
    };
  }

  return {
    title: `${vulnTotal} vulnerabilit${vulnTotal === 1 ? "y" : "ies"} found`,
    subtitle:
      "Review the findings below and prioritize remediation on exposed endpoints.",
    icon: AlertTriangle,
    bannerClass:
      "border-amber-200/80 bg-gradient-to-br from-amber-50 via-yellow-50/80 to-orange-50 text-amber-950 dark:border-amber-900 dark:from-amber-950/40 dark:via-yellow-950/20 dark:to-orange-950/30 dark:text-amber-50",
  };
}

function formatReportDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function MetricCard({
  icon: Icon,
  label,
  value,
  accent,
  isText = false,
  highlight = false,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  accent: string;
  isText?: boolean;
  highlight?: boolean;
}) {
  return (
    <Card
      className={cn(
        "overflow-hidden border-0 bg-gradient-to-br shadow-sm ring-1 ring-black/5 dark:ring-white/10",
        accent,
        highlight && "ring-2 ring-red-500/40",
      )}
    >
      <CardContent className="flex items-start gap-3 p-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background/60 shadow-sm backdrop-blur-sm">
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide opacity-70">
            {label}
          </p>
          <p
            className={cn(
              "mt-0.5 font-semibold leading-tight",
              isText ? "truncate text-sm" : "text-2xl tabular-nums",
            )}
            title={isText ? value : undefined}
          >
            {value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function SeverityBar({ counts }: { counts: SeverityCounts }) {
  const total = SEVERITY_ORDER.reduce((sum, level) => sum + (counts[level] ?? 0), 0);

  if (total === 0) {
    return (
      <div className="flex h-3 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">
        No classified findings
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex h-3 overflow-hidden rounded-full bg-muted shadow-inner">
        {SEVERITY_ORDER.map((level) => {
          const count = counts[level] ?? 0;
          if (count === 0) {
            return null;
          }
          const width = (count / total) * 100;
          return (
            <div
              key={level}
              className={cn("h-full transition-all", SEVERITY_BAR_COLORS[level])}
              style={{ width: `${width}%` }}
              title={`${level}: ${count}`}
            />
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {total} total finding{total === 1 ? "" : "s"} across all severity levels
      </p>
    </div>
  );
}

function RiskRow({
  level,
  count,
  total,
}: {
  level: string;
  count: number;
  total: number;
}) {
  const pct = Math.round((count / Math.max(total, 1)) * 100);
  const colors: Record<string, string> = {
    HIGH: "bg-red-500",
    MEDIUM: "bg-amber-500",
    MED: "bg-amber-500",
    LOW: "bg-sky-500",
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{level}</span>
        <span className="tabular-nums text-muted-foreground">
          {count} endpoint{count === 1 ? "" : "s"}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", colors[level.toUpperCase()] ?? "bg-zinc-400")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function EmptyFindings({
  filter,
  vulnTotal,
}: {
  filter: FindingFilter;
  vulnTotal: number;
}) {
  if (filter === "vulnerabilities" && vulnTotal === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-muted/30 py-12 text-center">
        <CheckCircle2 className="size-10 text-emerald-500" />
        <div>
          <p className="font-medium">No vulnerabilities in this scan</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Switch to &ldquo;All&rdquo; to see informational test results.
          </p>
        </div>
      </div>
    );
  }

  return (
    <p className="py-8 text-center text-sm text-muted-foreground">
      No findings match this filter.
    </p>
  );
}

function FindingCard({ finding }: { finding: ReportFinding }) {
  const [expanded, setExpanded] = useState(false);
  const severity = (finding.severity ?? "INFO").toUpperCase();
  const method = parseMethod(finding.endpoint);
  const path = parsePath(finding.endpoint);
  const hasDetails = Boolean(finding.payload || finding.response_body || finding.injection_point);

  return (
    <article
      className={cn(
        "overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md",
        "ring-1 ring-inset",
        SEVERITY_RING_COLORS[severity] ?? SEVERITY_RING_COLORS.INFO,
        finding.is_vulnerability && "border-l-4",
        finding.is_vulnerability && severity === "CRITICAL" && "border-l-red-500",
        finding.is_vulnerability && severity === "HIGH" && "border-l-orange-500",
        finding.is_vulnerability && severity === "MEDIUM" && "border-l-amber-500",
        finding.is_vulnerability && severity === "LOW" && "border-l-sky-500",
        finding.is_vulnerability &&
          !["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(severity) &&
          "border-l-zinc-400",
      )}
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {method && <MethodBadge method={method} />}
            <code className="truncate rounded-md bg-muted px-2 py-0.5 font-mono text-sm">
              {path || finding.endpoint || "—"}
            </code>
            {finding.is_vulnerability ? (
              <Badge variant="destructive" className="gap-1">
                <Bug className="size-3" />
                Vulnerability
              </Badge>
            ) : (
              <Badge variant="secondary">Info</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="outline" className="font-normal">
              {finding.attack_type || "Unknown attack"}
            </Badge>
            {finding.injection_point && (
              <span className="text-muted-foreground">
                via <span className="font-medium text-foreground">{finding.injection_point}</span>
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {finding.reason || "No classification reason provided."}
          </p>
        </div>

        <div className="flex shrink-0 flex-row items-center gap-2 sm:flex-col sm:items-end">
          <SeverityBadge severity={finding.severity} />
          <StatusCodeBadge code={finding.status_code} />
        </div>
      </div>

      {hasDetails && (
        <div className="border-t bg-muted/20 px-4 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1 px-2 text-xs text-muted-foreground"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3.5" />
                Hide details
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" />
                Show payload & response
              </>
            )}
          </Button>

          {expanded && (
            <div className="grid gap-3 pb-3 pt-1 sm:grid-cols-2">
              {finding.payload && (
                <DetailBlock label="Payload" value={finding.payload} />
              )}
              {finding.response_body && (
                <DetailBlock label="Response" value={finding.response_body} />
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <pre className="max-h-32 overflow-auto rounded-lg border bg-background p-2 font-mono text-xs">
        {value}
      </pre>
    </div>
  );
}

function MethodBadge({ method }: { method: string }) {
  const styles: Record<string, string> = {
    GET: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300",
    POST: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300",
    PUT: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300",
    PATCH: "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300",
    DELETE: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300",
  };

  return (
    <Badge
      variant="outline"
      className={cn("font-mono font-bold", styles[method] ?? "")}
    >
      {method}
    </Badge>
  );
}

function StatusCodeBadge({ code }: { code: number | undefined }) {
  if (code === undefined || code === null) {
    return (
      <Badge variant="outline" className="tabular-nums text-muted-foreground">
        —
      </Badge>
    );
  }

  const style =
    code >= 500
      ? "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300"
      : code >= 400
        ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300"
        : code >= 200
          ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
          : "bg-zinc-100 text-zinc-700 border-zinc-200";

  return (
    <Badge variant="outline" className={cn("font-mono tabular-nums", style)}>
      {code}
    </Badge>
  );
}

function parseMethod(endpoint: string | undefined) {
  if (!endpoint) {
    return "";
  }
  const match = endpoint.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s/i);
  return match ? match[1].toUpperCase() : "";
}

function parsePath(endpoint: string | undefined) {
  if (!endpoint) {
    return "";
  }
  return endpoint.replace(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+/i, "").trim();
}
