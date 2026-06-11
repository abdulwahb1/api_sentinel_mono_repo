"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GitCompare, History } from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { HistoryItem, HistoryListResponse } from "@/lib/api/types";
import { SeverityBadges } from "@/components/shared/severity-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      setLoading(true);
      setError("");

      try {
        const { data } = await apiFetchJson<HistoryListResponse>("/api/history");
        if (!cancelled) {
          setItems(data.items ?? []);
          setTotal(data.total ?? 0);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Failed to load scan history.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="size-5" />
              Scan history
            </CardTitle>
            <CardDescription>
              Review your previous security test runs. Full reports are loaded on
              demand.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/history/compare">
              <GitCompare className="mr-1 size-4" />
              Compare scans
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading && (
            <p className="text-sm text-muted-foreground">Loading history...</p>
          )}

          {!loading && error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">No scans yet.</p>
              <Button asChild>
                <Link href="/dashboard/upload-api">Run your first scan</Link>
              </Button>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Showing {items.length} of {total} runs
              </p>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Target API</th>
                      <th className="px-4 py-3 font-medium">Endpoints</th>
                      <th className="px-4 py-3 font-medium">Test cases</th>
                      <th className="px-4 py-3 font-medium">Vulnerabilities</th>
                      <th className="px-4 py-3 font-medium">Severity</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatDate(item.created_at)}
                        </td>
                        <td className="px-4 py-3 max-w-[220px] truncate">
                          {item.target_base_url || "—"}
                        </td>
                        <td className="px-4 py-3">{item.endpoints_total}</td>
                        <td className="px-4 py-3">{item.test_cases_total}</td>
                        <td className="px-4 py-3">
                          {item.vulnerabilities_total}
                        </td>
                        <td className="px-4 py-3">
                          <SeverityBadges counts={item.severity_counts} />
                        </td>
                        <td className="px-4 py-3">
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/history/${item.id}`}>
                              View
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
