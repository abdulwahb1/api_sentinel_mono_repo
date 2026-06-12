"use client";

import { useId, useMemo, useState, type ComponentType } from "react";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Gauge,
  Globe,
  Layers,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  XCircle,
} from "lucide-react";
import type { ReportFinding, ScanReport, SeverityCounts } from "@/lib/api/types";
import { getApiDataRecord } from "@/lib/api/backend";
import {
  formatAttackType,
  formatInjectionPoint,
  getRateLimitVerdict,
  getScanConnectivity,
  groupFindingsByEndpoint,
  hasPayloadOrResponse,
  type EndpointGroup,
  type RateLimitVerdict,
  type ScanConnectivity,
} from "@/lib/report-utils";
import { cn } from "@/lib/utils";
import { FindingDetailDialog } from "@/components/shared/finding-detail-dialog";
import { ReportExportButtons } from "@/components/shared/report-export-buttons";
import {
  SEVERITY_BAR_COLORS,
  SEVERITY_ORDER,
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
  const [detailFinding, setDetailFinding] = useState<ReportFinding | null>(null);

  const summary = report.summary;
  const vulnTotal = summary?.vulnerabilities_total ?? 0;
  const severityCounts = summary?.severity_counts ?? {};
  const riskCounts = summary?.risk_counts ?? {};

  const allFindings = report.results?.findings ?? [];

  const endpointGroups = useMemo(() => {
    const filtered =
      findingFilter === "vulnerabilities"
        ? allFindings.filter((f) => f.is_vulnerability)
        : allFindings;

    if (findingFilter === "vulnerabilities") {
      const groups = groupFindingsByEndpoint(filtered);
      return groups
        .map((group) => ({
          ...group,
          securityTests: group.securityTests.filter((t) => t.is_vulnerability),
          rateLimitFinding: group.rateLimitFinding?.is_vulnerability
            ? group.rateLimitFinding
            : undefined,
          testCount:
            group.securityTests.filter((t) => t.is_vulnerability).length +
            (group.rateLimitFinding?.is_vulnerability ? 1 : 0),
          vulnerabilityCount:
            group.securityTests.filter((t) => t.is_vulnerability).length +
            (group.rateLimitFinding?.is_vulnerability ? 1 : 0),
        }))
        .filter((g) => g.testCount > 0);
    }

    return groupFindingsByEndpoint(filtered);
  }, [allFindings, findingFilter]);

  const rateLimitGroups = useMemo(
    () => endpointGroups.filter((g) => g.rateLimitFinding),
    [endpointGroups],
  );

  const connectivity = useMemo(
    () => getScanConnectivity(allFindings, summary),
    [allFindings, summary],
  );

  const scanStatus = getScanStatus(
    vulnTotal,
    severityCounts,
    connectivity,
    summary?.target_base_url,
  );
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

          <div className="flex flex-col items-start gap-3 text-sm sm:items-end">
            <ReportExportButtons report={report} />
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

      {rateLimitGroups.length > 0 && findingFilter === "all" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="size-4" />
              Rate limiting check
            </CardTitle>
            <CardDescription>
              One burst test per endpoint — did the API throttle rapid requests?
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {rateLimitGroups.map((group) => (
              <RateLimitSummaryCard
                key={`rl-${group.endpoint}`}
                group={group}
                onViewDetails={() =>
                  group.rateLimitFinding &&
                  setDetailFinding(group.rateLimitFinding)
                }
              />
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Results by endpoint</CardTitle>
            <CardDescription>
              {endpointGroups.length} endpoint{endpointGroups.length === 1 ? "" : "s"}
              {findingFilter === "vulnerabilities" ? " with issues" : " tested"}
            </CardDescription>
          </div>
          <Tabs
            value={findingFilter}
            onValueChange={(value) => setFindingFilter(value as FindingFilter)}
          >
            <TabsList id={findingsFilterId}>
              <TabsTrigger value="all">All tests</TabsTrigger>
              <TabsTrigger value="vulnerabilities">Issues only</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {endpointGroups.length === 0 ? (
            <EmptyFindings filter={findingFilter} vulnTotal={vulnTotal} />
          ) : (
            <div className="space-y-4">
              {endpointGroups.map((group) => (
                <EndpointResultsGroup
                  key={group.endpoint}
                  group={group}
                  onViewDetails={setDetailFinding}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FindingDetailDialog
        finding={detailFinding}
        open={detailFinding !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetailFinding(null);
          }
        }}
      />
    </div>
  );
}

function getScanStatus(
  vulnTotal: number,
  counts: SeverityCounts,
  connectivity: ScanConnectivity,
  targetUrl?: string | null,
) {
  const critical = counts.CRITICAL ?? 0;
  const high = counts.HIGH ?? 0;

  if (connectivity.scanInconclusive) {
    const target = targetUrl || "the target API";
    return {
      title: "Scan inconclusive — could not reach target",
      subtitle: `All ${connectivity.connectionErrors} test(s) failed to connect to ${target}. Start the API (e.g. on the configured port) and run the scan again.`,
      icon: XCircle,
      bannerClass:
        "border-amber-200/80 bg-gradient-to-br from-amber-50 via-orange-50/90 to-yellow-50 text-amber-950 dark:border-amber-900 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-yellow-950/20 dark:text-amber-50",
    };
  }

  if (!connectivity.targetReachable && connectivity.connectionErrors > 0) {
    return {
      title: "Partial scan — some requests could not connect",
      subtitle: `${connectivity.connectionErrors} test(s) had connection errors and ${connectivity.successfulRequests} reached the target. Results may be incomplete.`,
      icon: AlertTriangle,
      bannerClass:
        "border-amber-200/80 bg-gradient-to-br from-amber-50 via-yellow-50/80 to-orange-50 text-amber-950 dark:border-amber-900 dark:from-amber-950/40 dark:via-yellow-950/20 dark:to-orange-950/30 dark:text-amber-50",
    };
  }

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

function RateLimitSummaryCard({
  group,
  onViewDetails,
}: {
  group: EndpointGroup;
  onViewDetails: () => void;
}) {
  const finding = group.rateLimitFinding!;
  const verdict = getRateLimitVerdict(finding);
  const VerdictIcon =
    verdict.status === "protected"
      ? ShieldCheck
      : verdict.status === "missing"
        ? ShieldX
        : AlertTriangle;

  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        verdict.status === "protected" &&
          "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20",
        verdict.status === "missing" &&
          "border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20",
        verdict.status === "inconclusive" &&
          "border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20",
      )}
    >
      <div className="flex items-start gap-3">
        <VerdictIcon
          className={cn(
            "mt-0.5 size-5 shrink-0",
            verdict.status === "protected" && "text-emerald-600",
            verdict.status === "missing" && "text-red-600",
            verdict.status === "inconclusive" && "text-amber-600",
          )}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {group.method && <MethodBadge method={group.method} />}
            <code className="truncate font-mono text-sm">{group.path}</code>
          </div>
          <p className="font-semibold text-sm">{verdict.title}</p>
          <p className="text-sm text-muted-foreground">{verdict.description}</p>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto px-0 text-xs"
            onClick={onViewDetails}
          >
            View burst details
            <ExternalLink className="ml-1 size-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function EndpointResultsGroup({
  group,
  onViewDetails,
}: {
  group: EndpointGroup;
  onViewDetails: (finding: ReportFinding) => void;
}) {
  const securityCount = group.securityTests.length;
  const hasRateLimit = Boolean(group.rateLimitFinding);

  return (
    <details
      open
      className="group/endpoint overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 marker:content-none [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open/endpoint:rotate-90" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {group.method && <MethodBadge method={group.method} />}
              <code className="truncate font-mono text-sm font-medium">{group.path}</code>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {securityCount} security test{securityCount === 1 ? "" : "s"}
              {hasRateLimit ? " + rate limit check" : ""}
              {group.vulnerabilityCount > 0 &&
                ` · ${group.vulnerabilityCount} issue${group.vulnerabilityCount === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
        {group.vulnerabilityCount > 0 ? (
          <Badge variant="destructive">{group.vulnerabilityCount} issues</Badge>
        ) : (
          <Badge variant="secondary" className="gap-1">
            <CheckCircle2 className="size-3" />
            All clear
          </Badge>
        )}
      </summary>

      <div className="border-t">
        {hasRateLimit && group.rateLimitFinding && (
          <RateLimitTestRow
            finding={group.rateLimitFinding}
            onViewDetails={() => onViewDetails(group.rateLimitFinding!)}
          />
        )}

        {group.securityTests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Security test</th>
                  <th className="px-4 py-2.5 font-medium">Where</th>
                  <th className="px-4 py-2.5 font-medium">Outcome</th>
                  <th className="px-4 py-2.5 font-medium">HTTP</th>
                  <th className="px-4 py-2.5 font-medium" />
                </tr>
              </thead>
              <tbody>
                {group.securityTests.map((finding, index) => (
                  <SecurityTestRow
                    key={`${finding.attack_type}-${index}`}
                    finding={finding}
                    onViewDetails={() => onViewDetails(finding)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {group.securityTests.length === 0 && !hasRateLimit && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No tests match this filter for this endpoint.
          </p>
        )}
      </div>
    </details>
  );
}

function RateLimitTestRow({
  finding,
  onViewDetails,
}: {
  finding: ReportFinding;
  onViewDetails: () => void;
}) {
  const verdict = getRateLimitVerdict(finding);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        verdict.status === "protected" && "bg-emerald-50/40 dark:bg-emerald-950/10",
        verdict.status === "missing" && "bg-red-50/40 dark:bg-red-950/10",
      )}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 text-muted-foreground" />
          <span className="font-medium">Rate limiting</span>
          <RateLimitStatusBadge verdict={verdict} />
        </div>
        <p className="text-sm text-muted-foreground">{verdict.description}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onViewDetails}>
        View details
      </Button>
    </div>
  );
}

function SecurityTestRow({
  finding,
  onViewDetails,
}: {
  finding: ReportFinding;
  onViewDetails: () => void;
}) {
  return (
    <tr className="border-b last:border-b-0 align-top hover:bg-muted/20">
      <td className="px-4 py-3 font-medium">
        {formatAttackType(finding.attack_type)}
      </td>
      <td className="px-4 py-3 text-muted-foreground">
        {formatInjectionPoint(finding.injection_point)}
      </td>
      <td className="px-4 py-3">
        <TestOutcome finding={finding} />
        <p className="mt-1 max-w-xs text-xs text-muted-foreground line-clamp-2">
          {finding.reason}
        </p>
      </td>
      <td className="px-4 py-3">
        <StatusCodeBadge code={finding.status_code} />
      </td>
      <td className="px-4 py-3 text-right">
        {hasPayloadOrResponse(finding) && (
          <Button type="button" variant="ghost" size="sm" onClick={onViewDetails}>
            Details
          </Button>
        )}
      </td>
    </tr>
  );
}

function TestOutcome({ finding }: { finding: ReportFinding }) {
  if (finding.connectivity_error) {
    return (
      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
        <XCircle className="size-3.5" />
        <span className="text-xs font-medium">Connection failed</span>
      </span>
    );
  }

  if (finding.is_vulnerability) {
    return (
      <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
        <XCircle className="size-3.5" />
        <span className="text-xs font-medium">Issue found</span>
        <SeverityBadge severity={finding.severity} />
        {finding.owasp_id && (
          <Badge variant="outline" className="text-[10px]">
            {finding.owasp_id}
          </Badge>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 className="size-3.5" />
      <span className="text-xs font-medium">Passed</span>
    </span>
  );
}

function RateLimitStatusBadge({ verdict }: { verdict: RateLimitVerdict }) {
  if (verdict.status === "protected") {
    return (
      <Badge className="bg-emerald-600 hover:bg-emerald-600">Protected</Badge>
    );
  }
  if (verdict.status === "missing") {
    return <Badge variant="destructive">Not protected</Badge>;
  }
  return <Badge variant="secondary">Unclear</Badge>;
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

