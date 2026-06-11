"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ScanReport } from "@/lib/api/types";
import { ScanReportView } from "@/components/shared/scan-report-view";
import { Button } from "@/components/ui/button";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? "";

export default function PublicShareReportPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [report, setReport] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API_BASE}/api/public/report/${token}`);
        const body = await response.json();
        if (!response.ok) {
          throw new Error(
            typeof body?.error === "string" ? body.error : "Share link unavailable.",
          );
        }
        const data = body?.data ?? body;
        if (!cancelled) setReport(data as ScanReport);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load report.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">API Sentinel</p>
            <p className="text-xs text-muted-foreground">Read-only shared report</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 p-6">
        {loading && (
          <p className="text-sm text-muted-foreground">Loading report…</p>
        )}
        {!loading && error && (
          <p className="text-sm text-destructive">{error}</p>
        )}
        {!loading && !error && report && <ScanReportView report={report} />}
      </main>
    </div>
  );
}
