import React, { RefObject } from "react";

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
}

const Scan = ({
  requiresAuth,
  bearerInputRef,
  bearerToken,
  setBearerToken,
  targetBaseUrl,
  selectedRoutes,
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
