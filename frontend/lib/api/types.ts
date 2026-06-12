export type SeverityCounts = Partial<
  Record<"CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO", number>
>;

export type HistoryItem = {
  id: string;
  upload_id: string | null;
  user_id?: string | null;
  created_at: string;
  target_base_url: string | null;
  endpoints_total: number;
  test_cases_total: number;
  vulnerabilities_total: number;
  severity_counts: SeverityCounts;
};

export type HistoryListResponse = {
  items: HistoryItem[];
  total: number;
};

export type BurstStats = {
  request_count?: number;
  success?: number;
  rate_limited?: number;
  throttled_other?: number;
  errors?: number;
  status_codes?: Record<string, number>;
  rate_limit_headers?: string[];
  first_rate_limit_at?: number | null;
  elapsed_ms_total?: number;
};

export type ReportFinding = {
  endpoint?: string;
  attack_type?: string;
  injection_point?: string;
  payload?: string;
  status_code?: number;
  is_vulnerability?: boolean;
  severity?: string;
  reason?: string;
  response_body?: string;
  burst_stats?: BurstStats;
  owasp_id?: string | null;
  owasp_name?: string | null;
  suppressed?: boolean;
  suppression_reason?: string;
  connectivity_error?: boolean;
};

export type InventoryItem = {
  upload_id: string;
  title: string;
  filename?: string | null;
  spec_version?: string | null;
  endpoints_count: number;
  uploaded_at?: string;
  last_scan_at?: string | null;
  last_scan_id?: string | null;
  last_target_url?: string | null;
  last_vulnerabilities?: number | null;
};

export type InventoryResponse = {
  items: InventoryItem[];
  total: number;
};

export type ScanReport = {
  id: string;
  upload_id?: string | null;
  user_id?: string | null;
  created_at?: string;
  summary?: {
    target_base_url?: string | null;
    endpoints_total?: number;
    test_cases_total?: number;
    vulnerabilities_total?: number;
    severity_counts?: SeverityCounts;
    risk_counts?: Record<string, number>;
    connection_errors?: number;
    successful_requests?: number;
    target_reachable?: boolean;
    scan_inconclusive?: boolean;
  };
  results?: {
    findings?: ReportFinding[];
    meta?: Record<string, unknown>;
  };
};
