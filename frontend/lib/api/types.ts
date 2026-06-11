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
  };
  results?: {
    findings?: ReportFinding[];
    meta?: Record<string, unknown>;
  };
};
