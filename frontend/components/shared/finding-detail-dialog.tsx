"use client";

import { useState } from "react";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import type { ReportFinding } from "@/lib/api/types";
import { suppressFinding } from "@/lib/suppressions-api";
import {
  formatAttackType,
  formatInjectionPoint,
  getRateLimitVerdict,
  isRateLimitFinding,
  parseMethod,
  parsePath,
} from "@/lib/report-utils";
import { SeverityBadge } from "@/components/shared/severity-badges";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type FindingDetailDialogProps = {
  finding: ReportFinding | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function FindingDetailDialog({
  finding,
  open,
  onOpenChange,
}: FindingDetailDialogProps) {
  const [suppressing, setSuppressing] = useState(false);

  if (!finding) {
    return null;
  }

  async function handleSuppress() {
    setSuppressing(true);
    try {
      await suppressFinding(finding!, "Marked as false positive");
      toast.success("Finding suppressed for future scans and comparisons.");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to suppress finding.",
      );
    } finally {
      setSuppressing(false);
    }
  }

  const method = parseMethod(finding.endpoint);
  const path = parsePath(finding.endpoint);
  const isRateLimit = isRateLimitFinding(finding);
  const rateVerdict = isRateLimit ? getRateLimitVerdict(finding) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{formatAttackType(finding.attack_type)}</DialogTitle>
          <DialogDescription>
            {method && <span className="font-mono font-medium">{method} </span>}
            <span className="font-mono">{path || finding.endpoint}</span>
            {" · "}
            {formatInjectionPoint(finding.injection_point)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={finding.severity} />
            {finding.owasp_id && (
              <Badge variant="outline" title={finding.owasp_name ?? undefined}>
                {finding.owasp_id}
                {finding.owasp_name ? ` · ${finding.owasp_name}` : ""}
              </Badge>
            )}
            {finding.suppressed && (
              <Badge variant="secondary">Suppressed</Badge>
            )}
            {finding.status_code != null && (
              <Badge variant="outline" className="font-mono tabular-nums">
                HTTP {finding.status_code}
              </Badge>
            )}
            <Badge variant={finding.is_vulnerability ? "destructive" : "secondary"}>
              {finding.is_vulnerability ? "Vulnerability" : "Passed / Info"}
            </Badge>
          </div>

          {finding.reason && (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Result
              </p>
              <p className="mt-1 text-sm leading-relaxed">{finding.reason}</p>
            </div>
          )}

          {isRateLimit && rateVerdict && finding.burst_stats && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm font-semibold">{rateVerdict.title}</p>
              <p className="text-sm text-muted-foreground">{rateVerdict.description}</p>
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <Stat label="Burst size" value={finding.burst_stats.request_count ?? "—"} />
                <Stat label="Succeeded" value={finding.burst_stats.success ?? 0} />
                <Stat
                  label="Throttled"
                  value={
                    (finding.burst_stats.rate_limited ?? 0) +
                    (finding.burst_stats.throttled_other ?? 0)
                  }
                />
                <Stat label="Errors" value={finding.burst_stats.errors ?? 0} />
              </dl>
              {finding.burst_stats.status_codes && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(finding.burst_stats.status_codes).map(([code, count]) => (
                    <Badge key={code} variant="outline" className="font-mono">
                      {code} × {count}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {!isRateLimit && finding.payload && (
            <DetailSection label="Payload sent" value={finding.payload} />
          )}

          {finding.response_body && !isRateLimit && (
            <DetailSection label="API response" value={finding.response_body} />
          )}

          {isRateLimit && finding.response_body && (
            <DetailSection label="Burst log" value={finding.response_body} />
          )}

          {finding.is_vulnerability && !finding.suppressed && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleSuppress()}
              disabled={suppressing}
            >
              <Ban className="mr-1 size-3.5" />
              {suppressing ? "Saving…" : "Mark as false positive"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function DetailSection({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/20 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
        {value}
      </pre>
    </div>
  );
}
