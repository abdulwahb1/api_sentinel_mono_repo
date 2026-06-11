"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, GitCompare } from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { HistoryItem, HistoryListResponse, ScanReport } from "@/lib/api/types";
import { compareReports } from "@/lib/compare-reports";
import { formatAttackType } from "@/lib/report-utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SeverityBadge } from "@/components/shared/severity-badges";

function FindingList({
  title,
  findings,
  empty,
}: {
  title: string;
  findings: ReturnType<typeof compareReports>["newIssues"];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{findings.length} item(s)</CardDescription>
      </CardHeader>
      <CardContent>
        {findings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {findings.map((finding, index) => (
              <li
                key={`${finding.endpoint}-${finding.attack_type}-${index}`}
                className="rounded-md border px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{finding.endpoint}</span>
                  {finding.severity && <SeverityBadge severity={finding.severity} />}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatAttackType(finding.attack_type)}
                  {finding.reason ? ` — ${finding.reason}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function CompareScansPage() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [reportAId, setReportAId] = useState("");
  const [reportBId, setReportBId] = useState("");
  const [reportA, setReportA] = useState<ScanReport | null>(null);
  const [reportB, setReportB] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetchJson<HistoryListResponse>("/api/history?limit=50")
      .then(({ data }) => setHistory(data.items ?? []))
      .catch(() => setHistory([]));
  }, []);

  async function loadComparison() {
    if (!reportAId || !reportBId) {
      setError("Select two reports to compare.");
      return;
    }
    if (reportAId === reportBId) {
      setError("Choose two different reports.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [a, b] = await Promise.all([
        apiFetchJson<ScanReport>(`/api/report/${reportAId}`),
        apiFetchJson<ScanReport>(`/api/report/${reportBId}`),
      ]);
      setReportA(a.data);
      setReportB(b.data);
    } catch (requestError) {
      setReportA(null);
      setReportB(null);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to load reports.",
      );
    } finally {
      setLoading(false);
    }
  }

  const comparison = useMemo(() => {
    if (!reportA || !reportB) {
      return null;
    }
    return compareReports(reportA, reportB);
  }, [reportA, reportB]);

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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitCompare className="size-5" />
            Compare scans
          </CardTitle>
          <CardDescription>
            Pick a baseline report (A) and a newer report (B) to see new,
            resolved, and persistent vulnerabilities.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Report A (baseline)</span>
              <select
                value={reportAId}
                onChange={(event) => setReportAId(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2"
              >
                <option value="">Select report…</option>
                {history.map((item) => (
                  <option key={item.id} value={item.id}>
                    {(item.target_base_url || item.id.slice(0, 8)) +
                      ` · ${item.vulnerabilities_total ?? 0} issues`}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Report B (newer)</span>
              <select
                value={reportBId}
                onChange={(event) => setReportBId(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2"
              >
                <option value="">Select report…</option>
                {history.map((item) => (
                  <option key={item.id} value={item.id}>
                    {(item.target_base_url || item.id.slice(0, 8)) +
                      ` · ${item.vulnerabilities_total ?? 0} issues`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button type="button" onClick={() => void loadComparison()} disabled={loading}>
            {loading ? "Loading…" : "Compare"}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {comparison && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Vulnerabilities</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">
                {comparison.summaryDelta.vulnsA} → {comparison.summaryDelta.vulnsB}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Test cases</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">
                {comparison.summaryDelta.testsA} → {comparison.summaryDelta.testsB}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Endpoints</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">
                {comparison.summaryDelta.endpointsA} → {comparison.summaryDelta.endpointsB}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <FindingList
              title="New issues"
              findings={comparison.newIssues}
              empty="No new vulnerabilities in report B."
            />
            <FindingList
              title="Resolved"
              findings={comparison.resolvedIssues}
              empty="Nothing was fixed since report A."
            />
            <FindingList
              title="Still open"
              findings={comparison.persistentIssues}
              empty="No overlapping vulnerabilities."
            />
          </div>
        </>
      )}
    </div>
  );
}
