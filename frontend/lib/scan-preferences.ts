export type TargetUrlMode = "localhost" | "custom";

export type ScanPreferences = {
  targetUrlMode: TargetUrlMode;
  localhostHost: string;
  localhostPort: string;
  customUrl: string;
  checkRateLimiting: boolean;
  rateLimitBurstSize: number;
};

const STORAGE_KEY = "api-sentinel-scan-preferences";

export const DEFAULT_SCAN_PREFERENCES: ScanPreferences = {
  targetUrlMode: "localhost",
  localhostHost: "localhost",
  localhostPort: "5001",
  customUrl: "",
  checkRateLimiting: true,
  rateLimitBurstSize: 25,
};

function clampBurstSize(value: number) {
  return Math.min(40, Math.max(5, value));
}

function normalizePreferences(raw: Partial<ScanPreferences>): ScanPreferences {
  return {
    targetUrlMode:
      raw.targetUrlMode === "custom" ? "custom" : DEFAULT_SCAN_PREFERENCES.targetUrlMode,
    localhostHost:
      typeof raw.localhostHost === "string" && raw.localhostHost.trim()
        ? raw.localhostHost.trim()
        : DEFAULT_SCAN_PREFERENCES.localhostHost,
    localhostPort:
      typeof raw.localhostPort === "string" && raw.localhostPort.trim()
        ? raw.localhostPort.trim()
        : DEFAULT_SCAN_PREFERENCES.localhostPort,
    customUrl: typeof raw.customUrl === "string" ? raw.customUrl.trim() : "",
    checkRateLimiting:
      typeof raw.checkRateLimiting === "boolean"
        ? raw.checkRateLimiting
        : DEFAULT_SCAN_PREFERENCES.checkRateLimiting,
    rateLimitBurstSize: clampBurstSize(
      typeof raw.rateLimitBurstSize === "number"
        ? raw.rateLimitBurstSize
        : DEFAULT_SCAN_PREFERENCES.rateLimitBurstSize,
    ),
  };
}

export function loadScanPreferences(): ScanPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_SCAN_PREFERENCES;
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return DEFAULT_SCAN_PREFERENCES;
    }
    const parsed = JSON.parse(stored) as Partial<ScanPreferences>;
    return normalizePreferences(parsed);
  } catch {
    return DEFAULT_SCAN_PREFERENCES;
  }
}

export function saveScanPreferences(prefs: ScanPreferences): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(normalizePreferences(prefs)),
  );
}
