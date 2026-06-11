import React from "react";

interface ReportProps {
  reportId: string;
  reportData: unknown;
  isFetchingReport: boolean;
}

const Report = ({ reportId, reportData, isFetchingReport }: ReportProps) => {
  return (
    <>
      {reportId && (
        <p className="text-sm text-muted-foreground">Report ID: {reportId}</p>
      )}

      {isFetchingReport ? (
        <p className="text-sm text-muted-foreground">Loading report...</p>
      ) : reportData ? (
        <pre className="max-h-128 overflow-x-auto overflow-y-auto rounded-lg border bg-muted/30 p-3 text-xs">
          {JSON.stringify(reportData, null, 2)}
        </pre>
      ) : (
        <p className="text-sm text-muted-foreground">
          No report data loaded yet. Use Refresh Report to fetch it.
        </p>
      )}
    </>
  );
};

export default Report;
