import { apiFetchJson } from "@/lib/api/backend";

export type NotificationSettings = {
  user_id: string;
  webhook_url?: string | null;
  slack_webhook_url?: string | null;
  notify_email?: string | null;
  notify_on_scan_complete?: boolean;
  notify_on_gate_failure?: boolean;
};

export async function loadNotificationSettings() {
  const { data } = await apiFetchJson<NotificationSettings>(
    "/api/notifications/settings",
  );
  return data;
}

export async function saveNotificationSettings(settings: Partial<NotificationSettings>) {
  const { data } = await apiFetchJson<NotificationSettings>(
    "/api/notifications/settings",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    },
  );
  return data;
}
