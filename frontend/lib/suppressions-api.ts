import { apiFetchJson } from "@/lib/api/backend";
import type { ReportFinding } from "@/lib/api/types";
import { findingKey } from "@/lib/compare-reports";

export async function suppressFinding(
  finding: ReportFinding,
  reason?: string,
) {
  const { data } = await apiFetchJson("/api/suppressions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fingerprint: findingKey(finding),
      finding,
      reason,
    }),
  });
  return data;
}

export async function unsuppressFinding(fingerprint: string) {
  await apiFetchJson(`/api/suppressions/${encodeURIComponent(fingerprint)}`, {
    method: "DELETE",
  });
}
