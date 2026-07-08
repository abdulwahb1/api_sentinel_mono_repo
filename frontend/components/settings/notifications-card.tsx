"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import {
  loadNotificationSettings,
  saveNotificationSettings,
  type NotificationSettings,
} from "@/lib/notification-settings";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NotificationsCard() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadNotificationSettings().then(setSettings).catch(() => setSettings(null));
  }, []);

  async function handleSave() {
    if (!settings) return;
    setSaving(true);
    try {
      await saveNotificationSettings(settings);
      toast.success("Notification settings saved.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!settings) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          Loading notification settings…
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="size-4" />
          Webhooks & notifications
        </CardTitle>
        <CardDescription>
          Get notified on scan complete or CI gate failure. Slack messages include
          your name and a public report link (no login). Email requires SMTP on
          the backend; set FRONTEND_URL in backend .env for correct share links.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="webhook-url">Webhook URL</Label>
          <Input
            id="webhook-url"
            value={settings.webhook_url ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, webhook_url: e.target.value })
            }
            placeholder="https://hooks.example.com/scan"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="slack-url">Slack incoming webhook</Label>
          <Input
            id="slack-url"
            value={settings.slack_webhook_url ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, slack_webhook_url: e.target.value })
            }
            placeholder="https://hooks.slack.com/services/..."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="notify-email">Email</Label>
          <Input
            id="notify-email"
            type="email"
            value={settings.notify_email ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, notify_email: e.target.value })
            }
            placeholder="you@company.com"
          />
        </div>
        <div className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={settings.notify_on_scan_complete ?? true}
              onCheckedChange={(checked) =>
                setSettings({
                  ...settings,
                  notify_on_scan_complete: checked === true,
                })
              }
            />
            Notify on scan complete
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={settings.notify_on_gate_failure ?? true}
              onCheckedChange={(checked) =>
                setSettings({
                  ...settings,
                  notify_on_gate_failure: checked === true,
                })
              }
            />
            Notify on CI gate failure
          </label>
        </div>
        <Button type="button" onClick={() => void handleSave()} disabled={saving}>
          {saving ? "Saving…" : "Save notification settings"}
        </Button>
      </CardContent>
    </Card>
  );
}
