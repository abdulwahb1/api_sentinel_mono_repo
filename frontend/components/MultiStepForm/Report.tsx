import Link from "next/link";
import { Loader2 } from "lucide-react";
import {
  ScanReportView,
  normalizeScanReport,
} from "@/components/shared/scan-report-view";
import { ReportExportButtons } from "@/components/shared/report-export-buttons";
import { Button } from "@/components/ui/button";

interface ReportProps {
  reportId: string;
  reportData: unknown;
  isFetchingReport: boolean;
}

const Report = ({ reportId, reportData, isFetchingReport }: ReportProps) => {
  const report = normalizeScanReport(reportData);

  if (isFetchingReport) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm">Generating your security report…</p>
      </div>
    );
  }

  if (!report) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No report data loaded yet. Use Refresh Report to fetch it.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ReportExportButtons report={report} />
        {reportId && (
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/history/${reportId}`}>Open in History</Link>
          </Button>
        )}
      </div>
      <ScanReportView report={report} showReportId />
    </div>
  );
};

export default Report;
