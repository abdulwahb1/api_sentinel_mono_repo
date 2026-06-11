"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Database, ExternalLink } from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { InventoryItem, InventoryResponse } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function formatDate(value?: string | null) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void apiFetchJson<InventoryResponse>("/api/inventory")
      .then(({ data }) => {
        if (!cancelled) setItems(data.items ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load inventory.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-5" />
            API inventory
          </CardTitle>
          <CardDescription>
            All uploaded OpenAPI / Swagger specs with version info and last scan
            results.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && (
            <p className="text-sm text-muted-foreground">Loading inventory…</p>
          )}
          {!loading && error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
          {!loading && !error && items.length === 0 && (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">No APIs uploaded yet.</p>
              <Button asChild>
                <Link href="/dashboard/upload-api">Upload your first spec</Link>
              </Button>
            </div>
          )}
          {!loading && !error && items.length > 0 && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">API</th>
                    <th className="px-4 py-3">Version</th>
                    <th className="px-4 py-3">Endpoints</th>
                    <th className="px-4 py-3">Uploaded</th>
                    <th className="px-4 py-3">Last scan</th>
                    <th className="px-4 py-3">Issues</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.upload_id} className="border-b last:border-b-0">
                      <td className="px-4 py-3">
                        <div className="font-medium">{item.title}</div>
                        {item.filename && (
                          <div className="text-xs text-muted-foreground">
                            {item.filename}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{item.spec_version || "—"}</td>
                      <td className="px-4 py-3">{item.endpoints_count}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(item.uploaded_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(item.last_scan_at)}
                      </td>
                      <td className="px-4 py-3">
                        {item.last_vulnerabilities ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        {item.last_scan_id ? (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/history/${item.last_scan_id}`}>
                              <ExternalLink className="mr-1 size-3.5" />
                              Report
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild size="sm" variant="outline">
                            <Link href="/dashboard/upload-api">Scan</Link>
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
