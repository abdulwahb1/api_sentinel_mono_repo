import type { HistoryItem, SeverityCounts } from "@/lib/api/types";

export const SEVERITY_CHART_COLORS: Record<string, string> = {
  CRITICAL: "#ef4444",
  HIGH: "#f97316",
  MEDIUM: "#f59e0b",
  LOW: "#38bdf8",
  INFO: "#a1a1aa",
};

const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const;

export type DashboardTotals = {
  scans: number;
  vulnerabilities: number;
  endpoints: number;
  testCases: number;
  cleanScans: number;
};

export function computeTotals(items: HistoryItem[]): DashboardTotals {
  return items.reduce(
    (acc, item) => ({
      scans: acc.scans + 1,
      vulnerabilities: acc.vulnerabilities + (item.vulnerabilities_total ?? 0),
      endpoints: acc.endpoints + (item.endpoints_total ?? 0),
      testCases: acc.testCases + (item.test_cases_total ?? 0),
      cleanScans:
        acc.cleanScans + ((item.vulnerabilities_total ?? 0) === 0 ? 1 : 0),
    }),
    { scans: 0, vulnerabilities: 0, endpoints: 0, testCases: 0, cleanScans: 0 },
  );
}

export function aggregateSeverity(items: HistoryItem[]) {
  const totals: SeverityCounts = {};

  for (const item of items) {
    const counts = item.severity_counts ?? {};
    for (const level of SEVERITY_ORDER) {
      totals[level] = (totals[level] ?? 0) + (counts[level] ?? 0);
    }
  }

  return SEVERITY_ORDER.map((level) => ({
    name: level,
    value: totals[level] ?? 0,
    fill: SEVERITY_CHART_COLORS[level],
  })).filter((entry) => entry.value > 0);
}

export function scansByDay(items: HistoryItem[], days = 14) {
  const now = new Date();
  const buckets = new Map<string, { scans: number; vulns: number }>();

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { scans: 0, vulns: 0 });
  }

  for (const item of items) {
    const key = item.created_at?.slice(0, 10);
    if (!key || !buckets.has(key)) {
      continue;
    }
    const bucket = buckets.get(key)!;
    bucket.scans += 1;
    bucket.vulns += item.vulnerabilities_total ?? 0;
  }

  return [...buckets.entries()].map(([date, data]) => ({
    date: formatShortDate(date),
    scans: data.scans,
    vulns: data.vulns,
  }));
}

export function recentScanTrend(items: HistoryItem[], limit = 8) {
  return [...items]
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )
    .slice(-limit)
    .map((item, index) => ({
      label: `Scan ${index + 1}`,
      vulns: item.vulnerabilities_total ?? 0,
      tests: item.test_cases_total ?? 0,
      endpoints: item.endpoints_total ?? 0,
      date: formatShortDate(item.created_at),
    }));
}

export function uniqueTargets(items: HistoryItem[]) {
  const targets = new Set(
    items.map((i) => i.target_base_url).filter(Boolean) as string[],
  );
  return targets.size;
}

function formatShortDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function formatRelativeDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}
