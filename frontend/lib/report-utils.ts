import type { BurstStats, ReportFinding } from "@/lib/api/types";

export type EndpointGroup = {
  endpoint: string;
  method: string;
  path: string;
  rateLimitFinding?: ReportFinding;
  securityTests: ReportFinding[];
  vulnerabilityCount: number;
  testCount: number;
};

export type RateLimitVerdict = {
  status: "protected" | "missing" | "inconclusive";
  title: string;
  description: string;
};

export type ScanConnectivity = {
  connectionErrors: number;
  successfulRequests: number;
  targetReachable: boolean;
  scanInconclusive: boolean;
};

export function getScanConnectivity(
  findings: ReportFinding[],
  summary?: {
    connection_errors?: number;
    successful_requests?: number;
    target_reachable?: boolean;
    scan_inconclusive?: boolean;
  },
): ScanConnectivity {
  const fromFindings = findings.filter((f) => f.connectivity_error).length;
  const connectionErrors = summary?.connection_errors ?? fromFindings;
  const successfulRequests =
    summary?.successful_requests ??
    findings.filter(
      (f) => !f.connectivity_error && (f.status_code ?? 0) > 0,
    ).length;
  const total = findings.length;
  const scanInconclusive =
    summary?.scan_inconclusive ??
    (total > 0 && connectionErrors === total);
  const targetReachable =
    summary?.target_reachable ?? successfulRequests > 0;

  return {
    connectionErrors,
    successfulRequests,
    targetReachable,
    scanInconclusive,
  };
}

export function parseMethod(endpoint: string | undefined) {
  if (!endpoint) {
    return "";
  }
  const match = endpoint.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s/i);
  return match ? match[1].toUpperCase() : "";
}

export function parsePath(endpoint: string | undefined) {
  if (!endpoint) {
    return "";
  }
  return endpoint.replace(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+/i, "").trim();
}

export function formatAttackType(attackType: string | undefined) {
  if (!attackType) {
    return "Unknown test";
  }
  if (attackType.toUpperCase() === "RATE_LIMITING") {
    return "Rate limiting";
  }
  return attackType
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatInjectionPoint(point: string | undefined) {
  if (!point) {
    return "—";
  }
  if (point === "burst") {
    return "Rapid burst";
  }
  return point.charAt(0).toUpperCase() + point.slice(1);
}

export function isRateLimitFinding(finding: ReportFinding) {
  return (finding.attack_type ?? "").toUpperCase() === "RATE_LIMITING";
}

export function getRateLimitVerdict(finding: ReportFinding): RateLimitVerdict {
  const stats = finding.burst_stats;
  const total =
    stats?.request_count ??
    (Number.parseInt(finding.payload ?? "0", 10) || 0);

  if (!stats || total === 0) {
    return {
      status: "inconclusive",
      title: "Could not verify rate limiting",
      description:
        finding.reason ??
        "The burst test did not return enough data to determine whether throttling is enabled.",
    };
  }

  const throttled = (stats.rate_limited ?? 0) + (stats.throttled_other ?? 0);
  const success = stats.success ?? 0;
  const headers = stats.rate_limit_headers ?? [];
  const firstAt = stats.first_rate_limit_at;

  if (throttled > 0) {
    return {
      status: "protected",
      title: "Rate limiting is ON",
      description: firstAt
        ? `After ${firstAt - 1} successful requests, the API started throttling. ${throttled} of ${total} burst requests were blocked or slowed.`
        : `${throttled} of ${total} rapid requests were throttled — the API is limiting traffic.`,
    };
  }

  if (headers.length > 0) {
    return {
      status: "protected",
      title: "Rate limiting headers present",
      description: `The API returned rate-limit headers (${headers.join(", ")}) during the burst. Throttling may be configured even though no 429 responses appeared in this test.`,
    };
  }

  if (finding.is_vulnerability && success === total && total >= 10) {
    return {
      status: "missing",
      title: "Rate limiting is OFF",
      description: `All ${total} rapid requests returned success (2xx) with no throttling. This endpoint may be vulnerable to brute-force or abuse.`,
    };
  }

  if (finding.is_vulnerability) {
    return {
      status: "missing",
      title: "Weak or no rate limiting",
      description:
        finding.reason ??
        `Most burst requests (${success}/${total}) succeeded without being throttled.`,
    };
  }

  return {
    status: "inconclusive",
    title: "Rate limiting unclear",
    description:
      finding.reason ??
      `Mixed results: ${success} succeeded, ${throttled} throttled, ${stats.errors ?? 0} failed.`,
  };
}

export function groupFindingsByEndpoint(findings: ReportFinding[]): EndpointGroup[] {
  const map = new Map<string, EndpointGroup>();

  for (const finding of findings) {
    const endpoint = finding.endpoint || "Unknown endpoint";
    let group = map.get(endpoint);
    if (!group) {
      group = {
        endpoint,
        method: parseMethod(endpoint),
        path: parsePath(endpoint) || endpoint,
        securityTests: [],
        vulnerabilityCount: 0,
        testCount: 0,
      };
      map.set(endpoint, group);
    }

    group.testCount += 1;
    if (finding.is_vulnerability) {
      group.vulnerabilityCount += 1;
    }

    if (isRateLimitFinding(finding)) {
      group.rateLimitFinding = finding;
    } else {
      group.securityTests.push(finding);
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.vulnerabilityCount !== b.vulnerabilityCount) {
      return b.vulnerabilityCount - a.vulnerabilityCount;
    }
    return a.endpoint.localeCompare(b.endpoint);
  });
}

export function hasPayloadOrResponse(finding: ReportFinding) {
  return Boolean(
    finding.payload ||
      finding.response_body ||
      (finding.burst_stats && Object.keys(finding.burst_stats).length > 0),
  );
}

export function burstSummaryLine(stats: BurstStats | undefined) {
  if (!stats) {
    return "";
  }
  const parts: string[] = [];
  if (stats.success) {
    parts.push(`${stats.success} succeeded`);
  }
  const throttled = (stats.rate_limited ?? 0) + (stats.throttled_other ?? 0);
  if (throttled) {
    parts.push(`${throttled} throttled`);
  }
  if (stats.errors) {
    parts.push(`${stats.errors} errors`);
  }
  return parts.join(" · ");
}
