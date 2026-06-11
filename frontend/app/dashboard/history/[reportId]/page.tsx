"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { ScanReport } from "@/lib/api/types";
import { ScanReportView } from "@/components/shared/scan-report-view";
import { ShareReportButton } from "@/components/shared/share-report-button";
import { Button } from "@/components/ui/button";

export default function ReportDetailPage() {
  const params = useParams<{ reportId: string }>();
  const reportId = params.reportId;

  const [report, setReport] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/history">
            <ArrowLeft className="mr-1 size-4" />
            Back to history
          </Link>
        </Button>
        {report && <ShareReportButton reportId={report.id} />}
      </div>

      {loading && (
        <p className="text-sm text-muted-foreground">Loading report...</p>
      )}

      {!loading && error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      {!loading && !error && report && <ScanReportView report={report} />}
    </div>
  );
}
