import type { ReportFinding, ScanReport } from "@/lib/api/types";

export type FindingKey = string;

export function findingKey(finding: ReportFinding): FindingKey {
  return [
    finding.endpoint ?? "",
    finding.attack_type ?? "",
    finding.injection_point ?? "",
    finding.payload ?? "",
  ].join("::");
}

export type ReportComparison = {
  reportA: ScanReport;
  reportB: ScanReport;
  newIssues: ReportFinding[];
  resolvedIssues: ReportFinding[];
  persistentIssues: ReportFinding[];
  summaryDelta: {
    vulnsA: number;
    vulnsB: number;
    testsA: number;
    testsB: number;
    endpointsA: number;
    endpointsB: number;
  };
};

export function compareReports(
  reportA: ScanReport,
  reportB: ScanReport,
): ReportComparison {
  const vulnsA = (reportA.results?.findings ?? []).filter(
    (f) => f.is_vulnerability && !f.suppressed,
  );
  const vulnsB = (reportB.results?.findings ?? []).filter(
    (f) => f.is_vulnerability && !f.suppressed,
  );

  const mapA = new Map(vulnsA.map((f) => [findingKey(f), f]));
  const mapB = new Map(vulnsB.map((f) => [findingKey(f), f]));

  const newIssues: ReportFinding[] = [];
  const resolvedIssues: ReportFinding[] = [];
  const persistentIssues: ReportFinding[] = [];

  for (const [key, finding] of mapB) {
    if (mapA.has(key)) {
      persistentIssues.push(finding);
    } else {
      newIssues.push(finding);
    }
  }

  for (const [key, finding] of mapA) {
    if (!mapB.has(key)) {
      resolvedIssues.push(finding);
    }
  }

  return {
    reportA,
    reportB,
    newIssues,
    resolvedIssues,
    persistentIssues,
    summaryDelta: {
      vulnsA: reportA.summary?.vulnerabilities_total ?? vulnsA.length,
      vulnsB: reportB.summary?.vulnerabilities_total ?? vulnsB.length,
      testsA: reportA.summary?.test_cases_total ?? 0,
      testsB: reportB.summary?.test_cases_total ?? 0,
      endpointsA: reportA.summary?.endpoints_total ?? 0,
      endpointsB: reportB.summary?.endpoints_total ?? 0,
    },
  };
}
