import { createClient } from "@/lib/supabase/client";

export const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "";

export function parseApiMessage(responseBody: unknown) {
  if (!responseBody || typeof responseBody !== "object") {
    return "Unexpected server response.";
  }

  const record = responseBody as Record<string, unknown>;
  if (typeof record.message === "string") {
    return record.message;
  }
  if (typeof record.error === "string") {
    return record.error;
  }

  return "Request failed.";
}

export function getApiDataRecord(responseBody: unknown) {
  if (!responseBody || typeof responseBody !== "object") {
    return null;
  }

  const bodyRecord = responseBody as Record<string, unknown>;
  const dataRecord =
    bodyRecord.data && typeof bodyRecord.data === "object"
      ? (bodyRecord.data as Record<string, unknown>)
      : bodyRecord;

  return dataRecord;
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  const supabase = createClient();
  // getUser refreshes the session so access_token is valid for the backend.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token =
    session?.access_token ??
    (await supabase.auth.getUser()).data.session?.access_token;

  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const body = await response.json().catch(() => null);
  return { response, body };
}

export async function apiFetchJson<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<{ data: T; response: Response }> {
  const { response, body } = await apiFetch(path, init);

  if (!response.ok) {
    throw new Error(parseApiMessage(body));
  }

  const dataRecord = getApiDataRecord(body);
  return { data: (dataRecord ?? body) as T, response };
}
