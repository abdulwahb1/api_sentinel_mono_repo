"use client";

import { useState } from "react";
import { Link2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  buildPublicShareUrl,
  createShareLink,
  revokeShareLink,
} from "@/lib/share-report";

type ShareReportButtonProps = {
  reportId: string;
};

export function ShareReportButton({ reportId }: ShareReportButtonProps) {
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreate() {
    setLoading(true);
    try {
      const data = await createShareLink(reportId, 7);
      const url = buildPublicShareUrl(data.share_token);
      setShareUrl(url);
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied to clipboard (expires in 7 days).");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create share link.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRevoke() {
    setLoading(true);
    try {
      await revokeShareLink(reportId);
      setShareUrl("");
      toast.success("Share link disabled.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to disable share link.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!shareUrl ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCreate()}
          disabled={loading}
        >
          <Link2 className="mr-1 size-3.5" />
          {loading ? "Creating…" : "Share report"}
        </Button>
      ) : (
        <>
          <Button type="button" variant="outline" size="sm" asChild>
            <a href={shareUrl} target="_blank" rel="noopener noreferrer">
              Open share link
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRevoke()}
            disabled={loading}
          >
            <Unlink className="mr-1 size-3.5" />
            Revoke
          </Button>
        </>
      )}
    </div>
  );
}
