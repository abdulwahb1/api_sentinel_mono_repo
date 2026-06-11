import { apiFetchJson } from "@/lib/api/backend";

export type ShareLinkResponse = {
  report_id: string;
  share_token: string;
  share_enabled: boolean;
  share_expires_at?: string | null;
};

export async function createShareLink(reportId: string, expiresDays = 7) {
  const { data } = await apiFetchJson<ShareLinkResponse>(
    `/api/report/${reportId}/share`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expires_days: expiresDays }),
    },
  );
  return data;
}

export async function revokeShareLink(reportId: string) {
  await apiFetchJson(`/api/report/${reportId}/share`, { method: "DELETE" });
}

export function buildPublicShareUrl(shareToken: string) {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/share/${shareToken}`;
}
