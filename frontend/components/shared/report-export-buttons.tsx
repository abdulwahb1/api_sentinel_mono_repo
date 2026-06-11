"use client";

import { useState } from "react";
import { FileJson, FileText } from "lucide-react";
import { toast } from "sonner";
import type { ScanReport } from "@/lib/api/types";
import {
  downloadReportHtml,
  downloadReportJson,
  downloadReportPdf,
} from "@/lib/export-report";
import { Button } from "@/components/ui/button";

type ReportExportButtonsProps = {
  report: ScanReport | null;
  size?: "sm" | "default";
};

export function ReportExportButtons({
  report,
  size = "sm",
}: ReportExportButtonsProps) {
  const [exporting, setExporting] = useState(false);

  if (!report) {
    return null;
  }

  function handleJson() {
    try {
      downloadReportJson(report!);
      toast.success("JSON report downloaded.");
    } catch {
      toast.error("Failed to export JSON.");
    }
  }

  async function handlePdf() {
    setExporting(true);
    try {
      await downloadReportPdf(report!);
      toast.success("Print dialog opened — choose Save as PDF.");
    } catch (error) {
      try {
        await downloadReportHtml(report!);
        toast.message("Print dialog unavailable", {
          description:
            "Downloaded a branded HTML report instead. Open it and use Print → Save as PDF.",
        });
      } catch {
        toast.error(
          error instanceof Error ? error.message : "Failed to export PDF.",
        );
      }
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size={size} onClick={handleJson}>
        <FileJson className="mr-1 size-3.5" />
        Export JSON
      </Button>
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={handlePdf}
        disabled={exporting}
      >
        <FileText className="mr-1 size-3.5" />
        {exporting ? "Opening..." : "Export PDF"}
      </Button>
    </div>
  );
}
