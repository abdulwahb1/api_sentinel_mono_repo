"use client";

import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Upload from "@/components/MultiStepForm/Upload";
import SelectEndpoints from "@/components/MultiStepForm/SelectEndpoints";
import TargetApi, {
  type TargetUrlMode,
} from "@/components/MultiStepForm/TargetApi";
import Scan from "@/components/MultiStepForm/Scan";
import Report from "@/components/MultiStepForm/Report";
import { normalizeScanReport } from "@/components/shared/scan-report-view";
import {
  API_BASE_URL,
  apiFetch,
  getApiDataRecord,
  parseApiMessage,
} from "@/lib/api/backend";
import { notifyScanComplete } from "@/lib/notifications-store";
import { listEnvProfiles, type EnvProfile } from "@/lib/env-profiles";
import { loadScanPreferences } from "@/lib/scan-preferences";
import { cn } from "@/lib/utils";

const MAX_SELECTED_ENDPOINTS = 5;

const STEPS = [
  {
    id: 1,
    title: "Upload",
    description: "Upload a Swagger/OpenAPI file or paste raw JSON.",
  },
  {
    id: 2,
    title: "Select Endpoints",
    description: "Choose 1 to 5 endpoint indices for scanning.",
  },
  {
    id: 3,
    title: "Target API",
    description: "Configure where scan requests are sent.",
  },
  {
    id: 4,
    title: "Run Scan",
    description: "Trigger a security scan on the selected endpoints.",
  },
  {
    id: 5,
    title: "Report",
    description: "View the generated scan report.",
  },
] as const;

type StepId = (typeof STEPS)[number]["id"];

type UploadResult = {
  id: string;
  endpoints: unknown[];
};

function endpointLabel(endpoint: unknown, index: number) {
  if (typeof endpoint === "string") {
    return endpoint;
  }

  if (endpoint && typeof endpoint === "object") {
    const endpointRecord = endpoint as Record<string, unknown>;
    const method =
      typeof endpointRecord.method === "string"
        ? endpointRecord.method.toUpperCase()
        : "";
    const path =
      typeof endpointRecord.path === "string" ? endpointRecord.path : "";
    const summary =
      typeof endpointRecord.summary === "string" ? endpointRecord.summary : "";

    if (method || path) {
      return [method, path].filter(Boolean).join(" ");
    }

    if (summary) {
      return summary;
    }

    return JSON.stringify(endpointRecord);
  }

  return `Endpoint ${index + 1}`;
}

function endpointRequiresAuth(endpoint: unknown) {
  if (!endpoint || typeof endpoint !== "object") {
    return false;
  }

  const endpointRecord = endpoint as Record<string, unknown>;
  return endpointRecord.auth_required === true;
}

function isAuthRequiredScanError(responseBody: unknown, statusCode: number) {
  if (statusCode !== 400) {
    return false;
  }

  const message = parseApiMessage(responseBody).toLowerCase();
  if (message.includes("require auth") || message.includes("bearer token")) {
    return true;
  }

  const dataRecord = getApiDataRecord(responseBody);
  return Boolean(dataRecord?.requires_auth === true);
}

function normalizeUploadResponse(responseBody: unknown): UploadResult {
  const bodyRecord = (responseBody ?? {}) as Record<string, unknown>;
  const dataRecord = getApiDataRecord(responseBody) ?? bodyRecord;

  const idCandidate = dataRecord.id ?? bodyRecord.id;
  const id = typeof idCandidate === "string" ? idCandidate : "";

  const endpointsCandidate = dataRecord.endpoints ?? bodyRecord.endpoints;
  const endpoints = Array.isArray(endpointsCandidate) ? endpointsCandidate : [];

  return { id, endpoints };
}

function extractReportId(responseBody: unknown) {
  if (!responseBody || typeof responseBody !== "object") {
    return "";
  }

  const bodyRecord = responseBody as Record<string, unknown>;
  const dataRecord = getApiDataRecord(responseBody) ?? bodyRecord;

  const reportIdCandidate =
    dataRecord.report_id ??
    dataRecord.reportId ??
    dataRecord.id ??
    bodyRecord.report_id ??
    bodyRecord.reportId;

  return typeof reportIdCandidate === "string" ? reportIdCandidate : "";
}

function buildTargetBaseUrl({
  mode,
  localhostHost,
  localhostPort,
  customUrl,
}: {
  mode: TargetUrlMode;
  localhostHost: string;
  localhostPort: string;
  customUrl: string;
}) {
  if (mode === "localhost") {
    const host = localhostHost.trim() || "localhost";
    const port = localhostPort.trim();
    if (!port) {
      return "";
    }
    return `http://${host}:${port}`;
  }

  return customUrl.trim();
}

function validateTargetConfig({
  mode,
  localhostPort,
  customUrl,
}: {
  mode: TargetUrlMode;
  localhostPort: string;
  customUrl: string;
}) {
  if (mode === "localhost") {
    if (!localhostPort.trim()) {
      return "Enter a port for the localhost target.";
    }
    return null;
  }

  const trimmedUrl = customUrl.trim();
  if (!trimmedUrl) {
    return "Enter a URL for the custom target.";
  }

  try {
    new URL(trimmedUrl);
  } catch {
    return "Enter a valid URL (e.g. https://api.example.com).";
  }

  return null;
}

function getMaxAccessibleStep({
  uploadId,
  selectionSaved,
  targetConfigured,
  reportId,
}: {
  uploadId: string;
  selectionSaved: boolean;
  targetConfigured: boolean;
  reportId: string;
}): StepId {
  if (reportId) {
    return 5;
  }
  if (targetConfigured) {
    return 4;
  }
  if (selectionSaved) {
    return 3;
  }
  if (uploadId) {
    return 2;
  }
  return 1;
}

type StepIndicatorProps = {
  currentStep: StepId;
  maxAccessibleStep: StepId;
  onStepClick: (step: StepId) => void;
};

function StepIndicator({
  currentStep,
  maxAccessibleStep,
  onStepClick,
}: StepIndicatorProps) {
  return (
    <nav aria-label="Upload progress" className="mb-6">
      <ol className="flex items-center gap-2 sm:gap-4">
        {STEPS.map((step, index) => {
          const isComplete = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          const isAccessible = step.id <= maxAccessibleStep;
          const isLast = index === STEPS.length - 1;

          return (
            <li
              key={step.id}
              className="flex flex-1 items-center gap-2 sm:gap-4"
            >
              <button
                type="button"
                onClick={() => isAccessible && onStepClick(step.id)}
                disabled={!isAccessible}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left transition-colors",
                  isAccessible && !isCurrent && "hover:bg-muted/60",
                  !isAccessible && "cursor-not-allowed opacity-50",
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                    isComplete &&
                      "border-primary bg-primary text-primary-foreground",
                    isCurrent &&
                      !isComplete &&
                      "border-primary bg-primary/10 text-primary",
                    !isComplete &&
                      !isCurrent &&
                      "border-muted-foreground/30 text-muted-foreground",
                  )}
                >
                  {isComplete ? <Check className="size-4" /> : step.id}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span
                    className={cn(
                      "block truncate text-sm font-medium",
                      isCurrent ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {step.title}
                  </span>
                </span>
              </button>
              {!isLast && (
                <div
                  className={cn(
                    "hidden h-px flex-1 sm:block",
                    step.id < currentStep ? "bg-primary" : "bg-border",
                  )}
                  aria-hidden
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default function UploadPage() {
  const [currentStep, setCurrentStep] = useState<StepId>(1);
  const [file, setFile] = useState<File | null>(null);
  const [rawJson, setRawJson] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [endpoints, setEndpoints] = useState<unknown[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [selectionSaved, setSelectionSaved] = useState(false);
  const [reportId, setReportId] = useState("");
  const [reportData, setReportData] = useState<unknown>(null);
  const [bearerToken, setBearerToken] = useState("");
  const [targetUrlMode, setTargetUrlMode] = useState<TargetUrlMode>("localhost");
  const [localhostHost, setLocalhostHost] = useState("localhost");
  const [localhostPort, setLocalhostPort] = useState("5001");
  const [customUrl, setCustomUrl] = useState("");
  const [targetConfigured, setTargetConfigured] = useState(false);
  const [health, setHealth] = useState<string>("");
  const [error, setError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingSelection, setIsSavingSelection] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isFetchingReport, setIsFetchingReport] = useState(false);
  const [checkRateLimiting, setCheckRateLimiting] = useState(true);
  const [rateLimitBurstSize, setRateLimitBurstSize] = useState(25);
  const [envProfiles, setEnvProfiles] = useState<EnvProfile[]>([]);
  const [selectedEnvProfileId, setSelectedEnvProfileId] = useState("");
  const bearerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void listEnvProfiles()
      .then(setEnvProfiles)
      .catch(() => setEnvProfiles([]));
  }, []);

  useEffect(() => {
    const prefs = loadScanPreferences();
    setTargetUrlMode(prefs.targetUrlMode);
    setLocalhostHost(prefs.localhostHost);
    setLocalhostPort(prefs.localhostPort);
    setCustomUrl(prefs.customUrl);
    setCheckRateLimiting(prefs.checkRateLimiting);
    setRateLimitBurstSize(prefs.rateLimitBurstSize);
  }, []);

  const maxAccessibleStep = getMaxAccessibleStep({
    uploadId,
    selectionSaved,
    targetConfigured,
    reportId,
  });

  const targetBaseUrl = useMemo(
    () =>
      buildTargetBaseUrl({
        mode: targetUrlMode,
        localhostHost,
        localhostPort,
        customUrl,
      }),
    [targetUrlMode, localhostHost, localhostPort, customUrl],
  );

  const endpointLimitReached = selectedIndices.length >= MAX_SELECTED_ENDPOINTS;
  const canSaveSelection =
    selectedIndices.length >= 1 &&
    selectedIndices.length <= MAX_SELECTED_ENDPOINTS;

  const selectedCountText = useMemo(
    () => `${selectedIndices.length}/${MAX_SELECTED_ENDPOINTS} selected`,
    [selectedIndices.length],
  );
  const selectedEndpoints = useMemo(
    () =>
      selectedIndices
        .map((index) => endpoints[index])
        .filter((endpoint): endpoint is unknown => endpoint !== undefined),
    [endpoints, selectedIndices],
  );
  const selectedRoutes = useMemo(
    () =>
      selectedIndices.map((index) => ({
        index,
        label: endpointLabel(endpoints[index], index),
        authRequired: endpointRequiresAuth(endpoints[index]),
      })),
    [selectedIndices, endpoints],
  );
  const requiresAuth = useMemo(
    () => selectedEndpoints.some((endpoint) => endpointRequiresAuth(endpoint)),
    [selectedEndpoints],
  );

  const currentStepMeta = STEPS[currentStep - 1];

  useEffect(() => {
    if (currentStep === 4 && requiresAuth) {
      bearerInputRef.current?.focus();
    }
  }, [currentStep, requiresAuth]);

  useEffect(() => {
    if (selectedIndices.length === 0) {
      setBearerToken("");
    }
  }, [selectedIndices.length]);

  function goToStep(step: StepId) {
    if (step <= maxAccessibleStep) {
      setCurrentStep(step);
      setError("");
    }
  }

  function goBack() {
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as StepId);
      setError("");
    }
  }

  function resetFlowAfterUpload(
    nextUploadId: string,
    nextEndpoints: unknown[],
  ) {
    setUploadId(nextUploadId);
    setEndpoints(nextEndpoints);
    setSelectedIndices([]);
    setSelectionSaved(false);
    setTargetConfigured(false);
    setBearerToken("");
    setReportId("");
    setReportData(null);
    setCurrentStep(2);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);
  }

  function toggleIndex(index: number) {
    setSelectionSaved(false);
    setTargetConfigured(false);
    setSelectedIndices((prev) => {
      if (prev.includes(index)) {
        return prev.filter((item) => item !== index);
      }

      if (prev.length >= MAX_SELECTED_ENDPOINTS) {
        return prev;
      }

      return [...prev, index];
    });
  }

  async function runHealthCheck() {
    setError("");
    setHealth("Checking...");

    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(parseApiMessage(body));
      }
      setHealth("Backend is healthy.");
    } catch (requestError) {
      setHealth("");
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Health check failed.",
      );
    }
  }

  async function handleUpload() {
    setError("");
    setHealth("");
    setBearerToken("");
    setIsUploading(true);

    try {
      if (!file && !rawJson.trim()) {
        throw new Error("Provide either a file upload or raw JSON.");
      }

      const requestInit: RequestInit = { method: "POST" };

      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        requestInit.body = formData;
      } else {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawJson);
        } catch {
          throw new Error("Raw JSON is invalid.");
        }

        requestInit.body = JSON.stringify(parsedJson);
        requestInit.headers = { "Content-Type": "application/json" };
      }

      const { response, body } = await apiFetch("/api/upload", requestInit);

      if (!response.ok) {
        throw new Error(parseApiMessage(body));
      }

      const { id, endpoints: uploadedEndpoints } =
        normalizeUploadResponse(body);
      if (!id) {
        throw new Error("Upload succeeded but no upload id was returned.");
      }

      resetFlowAfterUpload(id, uploadedEndpoints);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function saveSelection() {
    setError("");
    setIsSavingSelection(true);

    try {
      if (!uploadId) {
        throw new Error("Upload first to get an upload id.");
      }
      if (!canSaveSelection) {
        throw new Error("Select at least one endpoint and at most five.");
      }

      const { response, body } = await apiFetch(
        `/api/upload/${uploadId}/select`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selected_indices: selectedIndices }),
        },
      );
      if (!response.ok) {
        throw new Error(parseApiMessage(body));
      }

      setSelectionSaved(true);
      setTargetConfigured(false);
      setCurrentStep(3);
    } catch (requestError) {
      setSelectionSaved(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to save endpoint selection.",
      );
    } finally {
      setIsSavingSelection(false);
    }
  }

  function continueFromTargetApi() {
    setError("");

    const validationError = validateTargetConfig({
      mode: targetUrlMode,
      localhostPort,
      customUrl,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setTargetConfigured(true);
    setCurrentStep(4);
  }

  async function fetchReportById(nextReportId: string) {
    const { response, body } = await apiFetch(`/api/report/${nextReportId}`);
    if (!response.ok) {
      throw new Error(parseApiMessage(body));
    }
    setReportData(getApiDataRecord(body) ?? body);
  }

  async function triggerScan() {
    setError("");
    setIsScanning(true);

    try {
      if (!uploadId) {
        throw new Error("Upload first to get an upload id.");
      }

      const scanPayload: Record<string, unknown> = {
        upload_id: uploadId,
        check_rate_limiting: checkRateLimiting,
        rate_limit_burst_size: rateLimitBurstSize,
      };
      if (selectedEnvProfileId) {
        scanPayload.env_profile_id = selectedEnvProfileId;
      } else if (targetBaseUrl) {
        scanPayload.base_url = targetBaseUrl;
      }
      if (requiresAuth) {
        scanPayload.auth = { type: "bearer", token: bearerToken.trim() };
      }

      const { response, body } = await apiFetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scanPayload),
      });
      if (!response.ok) {
        if (isAuthRequiredScanError(body, response.status)) {
          throw new Error(
            "Selected endpoint(s) require auth. Add Bearer token to continue.",
          );
        }
        throw new Error(parseApiMessage(body));
      }

      const nextReportId = extractReportId(body);
      if (!nextReportId) {
        throw new Error("Scan started but no report id was returned.");
      }

      setReportId(nextReportId);
      setCurrentStep(5);
      setBearerToken("");

      const inlineReport = normalizeScanReport(body);
      const vulnCount = inlineReport?.summary?.vulnerabilities_total ?? 0;
      notifyScanComplete({
        reportId: nextReportId,
        vulnerabilities: Number(vulnCount) || 0,
        target: targetBaseUrl || inlineReport?.summary?.target_base_url,
        scanInconclusive: inlineReport?.summary?.scan_inconclusive,
      });

      if (inlineReport) {
        setReportData(inlineReport);
      } else {
        setReportData(null);
        setIsFetchingReport(true);
        try {
          await fetchReportById(nextReportId);
        } catch (reportError) {
          setError(
            reportError instanceof Error
              ? reportError.message
              : "Scan succeeded but failed to load report.",
          );
        } finally {
          setIsFetchingReport(false);
        }
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to trigger scan.",
      );
    } finally {
      setIsScanning(false);
    }
  }

  async function fetchReport() {
    setError("");
    setIsFetchingReport(true);

    try {
      if (!reportId) {
        throw new Error("No report id available. Trigger scan first.");
      }

      await fetchReportById(reportId);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to load report.",
      );
    } finally {
      setIsFetchingReport(false);
    }
  }

  function startOver() {
    setCurrentStep(1);
    setFile(null);
    setRawJson("");
    setUploadId("");
    setEndpoints([]);
    setSelectedIndices([]);
    setSelectionSaved(false);
    setTargetConfigured(false);
    setReportId("");
    setReportData(null);
    setBearerToken("");
    setTargetUrlMode("localhost");
    setLocalhostHost("localhost");
    setLocalhostPort("5001");
    setCustomUrl("");
    setHealth("");
    setError("");
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-6">
      <StepIndicator
        currentStep={currentStep}
        maxAccessibleStep={maxAccessibleStep}
        onStepClick={goToStep}
      />

      <Card>
        <CardHeader>
          <CardTitle>
            Step {currentStep}: {currentStepMeta.title}
          </CardTitle>
          <CardDescription>{currentStepMeta.description}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {currentStep === 1 && (
            <Upload
              onFileChange={onFileChange}
              rawJson={rawJson}
              setRawJson={setRawJson}
              health={health}
              uploadId={uploadId}
              runHealthCheck={runHealthCheck}
            />
          )}

          {currentStep === 2 && (
            <SelectEndpoints
              endpoints={endpoints}
              selectedCountText={selectedCountText}
              selectedIndices={selectedIndices}
              endpointLimitReached={endpointLimitReached}
              endpointRequiresAuth={endpointRequiresAuth}
              toggleIndex={toggleIndex}
              endpointLabel={endpointLabel}
              uploadId={uploadId}
              selectionSaved={selectionSaved}
            />
          )}

          {currentStep === 3 && (
            <TargetApi
              targetUrlMode={targetUrlMode}
              setTargetUrlMode={(mode) => {
                setTargetUrlMode(mode);
                setTargetConfigured(false);
              }}
              localhostHost={localhostHost}
              setLocalhostHost={(host) => {
                setLocalhostHost(host);
                setTargetConfigured(false);
              }}
              localhostPort={localhostPort}
              setLocalhostPort={(port) => {
                setLocalhostPort(port);
                setTargetConfigured(false);
              }}
              customUrl={customUrl}
              setCustomUrl={(url) => {
                setCustomUrl(url);
                setTargetConfigured(false);
              }}
              resolvedTargetUrl={targetBaseUrl}
            />
          )}

          {currentStep === 4 && envProfiles.length > 0 && (
            <div className="mb-4 space-y-1">
              <label htmlFor="env-profile" className="text-sm font-medium">
                Environment profile (optional)
              </label>
              <select
                id="env-profile"
                value={selectedEnvProfileId}
                onChange={(e) => setSelectedEnvProfileId(e.target.value)}
                className="w-full max-w-md rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="">Use target from step 3</option>
                {envProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} — {profile.base_url}
                  </option>
                ))}
              </select>
            </div>
          )}

          {currentStep === 4 && (
            <Scan
              requiresAuth={requiresAuth}
              bearerInputRef={bearerInputRef}
              bearerToken={bearerToken}
              setBearerToken={setBearerToken}
              targetBaseUrl={
                envProfiles.find((p) => p.id === selectedEnvProfileId)?.base_url ||
                targetBaseUrl
              }
              selectedRoutes={selectedRoutes}
              checkRateLimiting={checkRateLimiting}
              setCheckRateLimiting={setCheckRateLimiting}
              rateLimitBurstSize={rateLimitBurstSize}
              setRateLimitBurstSize={setRateLimitBurstSize}
            />
          )}

          {currentStep === 5 && (
            <Report
              reportId={reportId}
              reportData={reportData}
              isFetchingReport={isFetchingReport}
            />
          )}

          {error && (
            <div
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3"
              role="alert"
            >
              <p className="text-sm font-medium text-destructive">
                Request Error
              </p>
              <p className="mt-1 text-sm">{error}</p>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-wrap justify-between gap-2 border-t pt-6">
          <div className="flex flex-wrap gap-2">
            {currentStep > 1 && currentStep < 5 && (
              <Button variant="outline" onClick={goBack}>
                Back
              </Button>
            )}
            {currentStep === 5 && (
              <Button variant="outline" onClick={startOver}>
                Start Over
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {currentStep === 1 && (
              <Button
                onClick={handleUpload}
                disabled={isUploading || (!file && !rawJson.trim())}
              >
                {isUploading ? "Uploading..." : "Upload & Continue"}
              </Button>
            )}

            {currentStep === 2 && (
              <Button
                onClick={saveSelection}
                disabled={!canSaveSelection || isSavingSelection || !uploadId}
              >
                {isSavingSelection ? "Saving..." : "Save & Continue"}
              </Button>
            )}

            {currentStep === 3 && (
              <Button onClick={continueFromTargetApi}>Continue</Button>
            )}

            {currentStep === 4 && (
              <Button
                onClick={triggerScan}
                disabled={
                  !uploadId ||
                  isScanning ||
                  (requiresAuth && !bearerToken.trim())
                }
              >
                {isScanning ? "Scanning..." : "Run Scan"}
              </Button>
            )}

            {currentStep === 5 && reportId && (
              <Button asChild variant="secondary">
                <Link href={`/dashboard/history/${reportId}`}>
                  View in History
                </Link>
              </Button>
            )}

            {currentStep === 5 && (
              <Button
                variant="outline"
                onClick={fetchReport}
                disabled={!reportId || isFetchingReport}
              >
                {isFetchingReport ? "Refreshing..." : "Refresh Report"}
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
