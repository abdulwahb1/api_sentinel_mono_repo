import React, { RefObject } from "react";
import { Gauge } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

type SelectedRoute = {
  index: number;
  label: string;
  authRequired: boolean;
};

interface ScanProps {
  requiresAuth: boolean;
  bearerInputRef: RefObject<HTMLInputElement | null>;
  bearerToken: string;
  setBearerToken: (bearerToken: string) => void;
  targetBaseUrl: string;
  selectedRoutes: SelectedRoute[];
  checkRateLimiting: boolean;
  setCheckRateLimiting: (value: boolean) => void;
  rateLimitBurstSize: number;
  setRateLimitBurstSize: (value: number) => void;
}

const Scan = ({
  requiresAuth,
  bearerInputRef,
  bearerToken,
  setBearerToken,
  targetBaseUrl,
  selectedRoutes,
  checkRateLimiting,
  setCheckRateLimiting,
  rateLimitBurstSize,
  setRateLimitBurstSize,
}: ScanProps) => {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Target API:{" "}
        <span className="font-medium text-foreground">
          {targetBaseUrl || "—"}
        </span>
      </p>

      <div className="space-y-2">
        <p className="text-sm font-medium">Routes to scan</p>
        {selectedRoutes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No routes selected. Go back and choose endpoints first.
          </p>
        ) : (
          <ul className="space-y-2">
            {selectedRoutes.map((route) => (
              <li
                key={route.index}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                <span className="font-semibold">[{route.index}]</span>{" "}
                {route.label}
                {route.authRequired && (
                  <span className="ml-2 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    Auth required
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border bg-muted/20 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Gauge className="size-4" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <p className="text-sm font-medium">Rate limiting check</p>
              <p className="text-xs text-muted-foreground">
                Sends a rapid burst of identical requests per endpoint to detect
                missing throttling (429, Retry-After, X-RateLimit headers).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="check-rate-limiting"
                checked={checkRateLimiting}
                onCheckedChange={(checked) =>
                  setCheckRateLimiting(checked === true)
                }
              />
              <Label htmlFor="check-rate-limiting" className="text-sm">
                Check rate limiting
              </Label>
            </div>
            {checkRateLimiting && (
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="burst-size" className="text-xs text-muted-foreground">
                  Burst size
                </Label>
                <input
                  id="burst-size"
                  type="number"
                  min={5}
                  max={40}
                  value={rateLimitBurstSize}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (!Number.isNaN(next)) {
                      setRateLimitBurstSize(Math.min(40, Math.max(5, next)));
                    }
                  }}
                  className="h-8 w-20 rounded-lg border border-input bg-background px-2 text-sm"
                />
                <span className="text-xs text-muted-foreground">requests (5–40)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {requiresAuth && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Bearer token</label>
          <input
            ref={bearerInputRef}
            type="password"
            placeholder="eyJhbGciOi..."
            value={bearerToken}
            onChange={(event) => setBearerToken(event.target.value)}
            className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          <p className="text-xs text-muted-foreground">
            One or more selected endpoints require authentication.
          </p>
        </div>
      )}
    </>
  );
};

export default Scan;
