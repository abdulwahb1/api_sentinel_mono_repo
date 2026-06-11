"use client";

import { useEffect, useState } from "react";
import { Globe, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createEnvProfile,
  deleteEnvProfile,
  listEnvProfiles,
  type EnvProfile,
} from "@/lib/env-profiles";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function EnvProfilesCard() {
  const [profiles, setProfiles] = useState<EnvProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      setProfiles(await listEnvProfiles());
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createEnvProfile({
        name: name.trim(),
        base_url: baseUrl.trim(),
        is_default: profiles.length === 0,
      });
      setName("");
      setBaseUrl("");
      await refresh();
      toast.success("Environment profile added.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteEnvProfile(id);
      await refresh();
      toast.success("Profile removed.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete profile.",
      );
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe className="size-4" />
          Environment profiles
        </CardTitle>
        <CardDescription>
          Save dev, staging, and production base URLs for quick scan targeting.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading profiles…</p>
        ) : profiles.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No profiles yet. Add dev, staging, or prod below.
          </p>
        ) : (
          <ul className="space-y-2">
            {profiles.map((profile) => (
              <li
                key={profile.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">{profile.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {profile.base_url}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleDelete(profile.id)}
                >
                  <Trash2 className="size-4 text-muted-foreground" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={(e) => void handleAdd(e)} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="env-name">Name</Label>
            <Input
              id="env-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Staging"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="env-url">Base URL</Label>
            <Input
              id="env-url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.staging.example.com"
              required
            />
          </div>
          <Button type="submit" disabled={saving} className="sm:col-span-2 w-fit">
            {saving ? "Adding…" : "Add profile"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
