import React from "react";

interface SelectEndpointsProps {
  endpoints: unknown[];
  selectedCountText: string;
  selectedIndices: number[];
  endpointLimitReached: boolean;
  endpointRequiresAuth: (endpoint: unknown) => boolean;
  toggleIndex: (index: number) => void;
  endpointLabel: (endpoint: unknown, index: number) => string;
  uploadId: string;
  selectionSaved: boolean;
}

const SelectEndpoints = ({
  endpoints,
  selectedCountText,
  selectedIndices,
  endpointLimitReached,
  endpointRequiresAuth,
  toggleIndex,
  endpointLabel,
  uploadId,
  selectionSaved,
}: SelectEndpointsProps) => {
  return (
    <>
      {uploadId && (
        <p className="text-sm text-muted-foreground">Upload ID: {uploadId}</p>
      )}

      {endpoints.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No endpoints available. Go back and upload a spec first.
        </p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{selectedCountText}</p>
          {endpoints.map((endpoint, index) => {
            const checked = selectedIndices.includes(index);
            const disabled = !checked && endpointLimitReached;
            const authRequired = endpointRequiresAuth(endpoint);
            return (
              <label
                key={index}
                className="flex items-start gap-2 rounded-lg border p-3 text-sm"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggleIndex(index)}
                  className="mt-0.5"
                />
                <span>
                  <span className="mr-1 font-semibold">[{index}]</span>
                  {endpointLabel(endpoint, index)}
                  {authRequired && (
                    <span className="ml-2 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      Auth required
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {selectionSaved && (
        <p className="text-sm text-green-600">Selection saved.</p>
      )}
    </>
  );
};

export default SelectEndpoints;
