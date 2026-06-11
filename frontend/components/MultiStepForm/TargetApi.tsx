import React from "react";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

export type TargetUrlMode = "localhost" | "custom";

interface TargetApiProps {
  targetUrlMode: TargetUrlMode;
  setTargetUrlMode: (mode: TargetUrlMode) => void;
  localhostHost: string;
  setLocalhostHost: (host: string) => void;
  localhostPort: string;
  setLocalhostPort: (port: string) => void;
  customUrl: string;
  setCustomUrl: (url: string) => void;
  resolvedTargetUrl: string;
}

const TargetApi = ({
  targetUrlMode,
  setTargetUrlMode,
  localhostHost,
  setLocalhostHost,
  localhostPort,
  setLocalhostPort,
  customUrl,
  setCustomUrl,
  resolvedTargetUrl,
}: TargetApiProps) => {
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="target-url-mode">Target type</Label>
        <select
          id="target-url-mode"
          value={targetUrlMode}
          onChange={(event) =>
            setTargetUrlMode(event.target.value as TargetUrlMode)
          }
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="localhost">Localhost</option>
          <option value="custom">Custom</option>
        </select>
      </div>

      {targetUrlMode === "localhost" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="localhost-host">Host</Label>
            <Input
              id="localhost-host"
              placeholder="localhost"
              value={localhostHost}
              onChange={(event) => setLocalhostHost(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="localhost-port">Port</Label>
            <Input
              id="localhost-port"
              type="number"
              placeholder="5001"
              value={localhostPort}
              onChange={(event) => setLocalhostPort(event.target.value)}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="custom-url">URL</Label>
          <Input
            id="custom-url"
            placeholder="https://api.example.com"
            value={customUrl}
            onChange={(event) => setCustomUrl(event.target.value)}
          />
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Where scan requests are sent. This overrides the base URL from the
        uploaded spec.
      </p>

      {resolvedTargetUrl && (
        <p className="text-sm text-muted-foreground">
          Resolved target:{" "}
          <span className="font-medium text-foreground">{resolvedTargetUrl}</span>
        </p>
      )}
    </>
  );
};

export default TargetApi;
