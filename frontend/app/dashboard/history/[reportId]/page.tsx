"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { ReportFinding, ScanReport } from "@/lib/api/types";
import {
  SeverityBadge,
  SeverityBadges,
} from "@/components/shared/severity-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export default function ReportDetailPage() {
  const params = useParams<{ reportId: string }>();
  const reportId = params.reportId;

  const [report, setReport] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vulnerabilitiesOnly, setVulnerabilitiesOnly] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadReport() {
      if (!reportId) {
        return;
      }

      setLoading(true);
      setError("");

      try {
        const { data } = await apiFetchJson<ScanReport>(`/api/report/${reportId}`);
        if (!cancelled) {
          setReport(data);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Failed to load report.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadReport();
    return () => {
      cancelled = true;
    };
  }, [reportId]);

  const findings = useMemo(() => {
    const all = report?.results?.findings ?? [];
    if (!vulnerabilitiesOnly) {
      return all;
    }
    return all.filter((finding) => finding.is_vulnerability);
  }, [report, vulnerabilitiesOnly]);

  const summary = report?.summary;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/history">
            <ArrowLeft className="mr-1 size-4" />
            Back to history
          </Link>
        </Button>
      </div>

      {loading && (
        <p className="text-sm text-muted-foreground">Loading report...</p>
      )}

      {!loading && error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      {!loading && !error && report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              title="Target API"
              value={summary?.target_base_url || "—"}
            />
            <SummaryCard
              title="Endpoints"
              value={String(summary?.endpoints_total ?? 0)}
            />
            <SummaryCard
              title="Test cases"
              value={String(summary?.test_cases_total ?? 0)}
            />
            <SummaryCard
              title="Vulnerabilities"
              value={String(summary?.vulnerabilities_total ?? 0)}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Severity breakdown</CardTitle>
              <CardDescription>
                Classified findings from this scan run
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SeverityBadges counts={summary?.severity_counts} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>Findings</CardTitle>
                <CardDescription>
                  {findings.length} result{findings.length === 1 ? "" : "s"}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="vuln-only"
                  checked={vulnerabilitiesOnly}
                  onCheckedChange={(checked) =>
                    setVulnerabilitiesOnly(checked === true)
                  }
                />
                <Label htmlFor="vuln-only">Vulnerabilities only</Label>
              </div>
            </CardHeader>
            <CardContent>
              {findings.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No findings match this filter.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Endpoint</th>
                        <th className="px-4 py-3 font-medium">Attack</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Severity</th>
                        <th className="px-4 py-3 font-medium">Vuln</th>
                        <th className="px-4 py-3 font-medium">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {findings.map((finding, index) => (
                        <FindingRow key={`${finding.endpoint}-${index}`} finding={finding} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function SummaryCard({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-lg break-all">{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function FindingRow({ finding }: { finding: ReportFinding }) {
  return (
    <tr className="border-b last:border-b-0 align-top">
      <td className="px-4 py-3">{finding.endpoint || "—"}</td>
      <td className="px-4 py-3">{finding.attack_type || "—"}</td>
      <td className="px-4 py-3">{finding.status_code ?? "—"}</td>
      <td className="px-4 py-3">
        <SeverityBadge severity={finding.severity} />
      </td>
      <td className="px-4 py-3">
        {finding.is_vulnerability ? "Yes" : "No"}
      </td>
      <td className="px-4 py-3 max-w-md text-muted-foreground">
        {finding.reason || "—"}
      </td>
    </tr>
  );
}
