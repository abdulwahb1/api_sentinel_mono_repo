import { apiFetchJson } from "@/lib/api/backend";

export type EnvProfile = {
  id: string;
  user_id: string;
  name: string;
  base_url: string;
  is_default: boolean;
  created_at: string;
};

export async function listEnvProfiles() {
  const { data } = await apiFetchJson<EnvProfile[]>("/api/env-profiles");
  return data ?? [];
}

export async function createEnvProfile(input: {
  name: string;
  base_url: string;
  is_default?: boolean;
}) {
  const { data } = await apiFetchJson<EnvProfile>("/api/env-profiles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return data;
}

export async function deleteEnvProfile(id: string) {
  await apiFetchJson(`/api/env-profiles/${id}`, { method: "DELETE" });
}
