import React, { ChangeEvent } from "react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";

interface UploadProps {
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  rawJson: string;
  setRawJson: (rawJson: string) => void;
  health: string;
  uploadId: string;
  runHealthCheck: () => Promise<void>;
}

const Upload = ({
  onFileChange,
  rawJson,
  setRawJson,
  health,
  uploadId,
  runHealthCheck,
}: UploadProps) => {
  return (
    <>
      <div className="space-y-2">
        <label className="text-sm font-medium">Swagger/OpenAPI file</label>
        <Input
          type="file"
          accept=".json,application/json"
          onChange={onFileChange}
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Raw JSON (optional)</label>
        <textarea
          value={rawJson}
          onChange={(event) => setRawJson(event.target.value)}
          placeholder='{"openapi":"3.0.0","paths":{}}'
          className="min-h-40 w-full rounded-lg border border-input bg-transparent p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={runHealthCheck}>
          Health Check
        </Button>
      </div>

      {health && <p className="text-sm text-green-600">{health}</p>}
      {uploadId && (
        <p className="text-sm text-muted-foreground">Upload ID: {uploadId}</p>
      )}
    </>
  );
};

export default Upload;
