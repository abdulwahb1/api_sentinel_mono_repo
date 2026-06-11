"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Gauge, LogOut, Moon, Server, Sun, User } from "lucide-react";
import { useTheme } from "next-themes";
import { EnvProfilesCard } from "@/components/settings/env-profiles-card";
import { NotificationsCard } from "@/components/settings/notifications-card";
import { API_BASE_URL } from "@/lib/api/backend";
import { signOutAndRedirect } from "@/lib/auth/sign-out";
import {
  DEFAULT_SCAN_PREFERENCES,
  loadScanPreferences,
  saveScanPreferences,
  type ScanPreferences,
  type TargetUrlMode,
} from "@/lib/scan-preferences";
import { createClient } from "@/lib/supabase/client";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrength } from "@/components/auth/password-strength";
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

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [loadingUser, setLoadingUser] = useState(true);
  const [savingName, setSavingName] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [prefs, setPrefs] = useState<ScanPreferences>(DEFAULT_SCAN_PREFERENCES);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [healthStatus, setHealthStatus] = useState("");
  const [checkingHealth, setCheckingHealth] = useState(false);

  const supabaseHost = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    try {
      return new URL(url).hostname || "—";
    } catch {
      return "—";
    }
  }, []);

  const resolvedTargetUrl = useMemo(() => {
    if (prefs.targetUrlMode === "custom") {
      return prefs.customUrl.trim() || "—";
    }
    const host = prefs.localhostHost.trim() || "localhost";
    const port = prefs.localhostPort.trim();
    return port ? `http://${host}:${port}` : "—";
  }, [prefs]);

  useEffect(() => {
    async function loadUser() {
      setLoadingUser(true);
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setEmail(user.email ?? "");
        const metadata = user.user_metadata as Record<string, unknown> | undefined;
        setFullName(
          typeof metadata?.full_name === "string" ? metadata.full_name : "",
        );
      }
      setLoadingUser(false);
    }

    setPrefs(loadScanPreferences());
    void loadUser();
  }, []);

  async function handleSaveName() {
    setSavingName(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      data: { full_name: fullName.trim() },
    });
    setSavingName(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Display name updated.");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }

    setSavingPassword(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPassword(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setPassword("");
    setConfirmPassword("");
    toast.success("Password updated.");
  }

  function handleSavePrefs() {
    setSavingPrefs(true);
    saveScanPreferences(prefs);
    setSavingPrefs(false);
    toast.success("Scan defaults saved. They apply on your next upload flow.");
  }

  function handleResetPrefs() {
    setPrefs(DEFAULT_SCAN_PREFERENCES);
    saveScanPreferences(DEFAULT_SCAN_PREFERENCES);
    toast.success("Scan defaults reset.");
  }

  async function runHealthCheck() {
    setCheckingHealth(true);
    setHealthStatus("Checking...");
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error("Backend returned an error.");
      }
      setHealthStatus("Backend is healthy.");
    } catch {
      setHealthStatus("Could not reach backend. Is it running on the configured URL?");
    } finally {
      setCheckingHealth(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto py-6">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="space-y-1">
          <p className="text-sm font-medium text-primary">Preferences</p>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Manage your account, scan defaults, and connection status.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="size-4" />
              Account
            </CardTitle>
            <CardDescription>Your profile and sign-in details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                value={loadingUser ? "Loading..." : email}
                readOnly
                disabled
                className="bg-muted/40"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fullName">Display name</Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                disabled={loadingUser}
              />
            </div>
            <Button
              type="button"
              onClick={() => void handleSaveName()}
              disabled={savingName || loadingUser}
            >
              {savingName ? "Saving..." : "Save display name"}
            </Button>

            <form onSubmit={handleChangePassword} className="space-y-4 border-t pt-5">
              <p className="text-sm font-medium">Change password</p>
              <div>
                <PasswordField
                  id="new-password"
                  label="New password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  minLength={6}
                />
                <PasswordStrength password={password} />
              </div>
              <PasswordField
                id="confirm-password"
                label="Confirm new password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                minLength={6}
              />
              <Button type="submit" variant="outline" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Update password"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="size-4" />
              Scan defaults
            </CardTitle>
            <CardDescription>
              Pre-fill the upload wizard on your next scan. Applied when you start
              a new upload flow.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pref-target-mode">Default target type</Label>
              <select
                id="pref-target-mode"
                value={prefs.targetUrlMode}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    targetUrlMode: e.target.value as TargetUrlMode,
                  }))
                }
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="localhost">Localhost</option>
                <option value="custom">Custom URL</option>
              </select>
            </div>

            {prefs.targetUrlMode === "localhost" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="pref-host">Host</Label>
                  <Input
                    id="pref-host"
                    value={prefs.localhostHost}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, localhostHost: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pref-port">Port</Label>
                  <Input
                    id="pref-port"
                    type="number"
                    value={prefs.localhostPort}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, localhostPort: e.target.value }))
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="pref-custom-url">Custom URL</Label>
                <Input
                  id="pref-custom-url"
                  placeholder="https://api.example.com"
                  value={prefs.customUrl}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, customUrl: e.target.value }))
                  }
                />
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Resolved target: <span className="font-mono">{resolvedTargetUrl}</span>
            </p>

            <div className="flex items-center gap-2">
              <Checkbox
                id="pref-rate-limit"
                checked={prefs.checkRateLimiting}
                onCheckedChange={(checked) =>
                  setPrefs((p) => ({
                    ...p,
                    checkRateLimiting: checked === true,
                  }))
                }
              />
              <Label htmlFor="pref-rate-limit">Check rate limiting by default</Label>
            </div>

            {prefs.checkRateLimiting && (
              <div className="flex items-center gap-2">
                <Label htmlFor="pref-burst" className="shrink-0 text-sm">
                  Burst size
                </Label>
                <Input
                  id="pref-burst"
                  type="number"
                  min={5}
                  max={40}
                  className="w-24"
                  value={prefs.rateLimitBurstSize}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (!Number.isNaN(next)) {
                      setPrefs((p) => ({
                        ...p,
                        rateLimitBurstSize: Math.min(40, Math.max(5, next)),
                      }));
                    }
                  }}
                />
                <span className="text-xs text-muted-foreground">requests (5–40)</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={handleSavePrefs} disabled={savingPrefs}>
                {savingPrefs ? "Saving..." : "Save scan defaults"}
              </Button>
              <Button type="button" variant="outline" onClick={handleResetPrefs}>
                Reset to defaults
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
              Appearance
            </CardTitle>
            <CardDescription>Theme preference for the dashboard</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={theme === "light" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("light")}
            >
              Light
            </Button>
            <Button
              type="button"
              variant={theme === "dark" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("dark")}
            >
              Dark
            </Button>
            <Button
              type="button"
              variant={theme === "system" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("system")}
            >
              System
            </Button>
          </CardContent>
        </Card>

        <EnvProfilesCard />
        <NotificationsCard />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Server className="size-4" />
              System
            </CardTitle>
            <CardDescription>Connection details (read-only)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Backend URL</dt>
                <dd className="font-mono text-xs break-all">
                  {API_BASE_URL || "Not configured"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Supabase project</dt>
                <dd className="font-mono text-xs">{supabaseHost}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => void runHealthCheck()}
                disabled={checkingHealth}
              >
                {checkingHealth ? "Checking..." : "Check backend health"}
              </Button>
              {healthStatus && (
                <span className="text-sm text-muted-foreground">{healthStatus}</span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Sign out</p>
              <p className="text-sm text-muted-foreground">
                End your session on this device.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              className="gap-2"
              onClick={() => void signOutAndRedirect()}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
