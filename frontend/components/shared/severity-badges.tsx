import { Badge } from "@/components/ui/badge";
import type { SeverityCounts } from "@/lib/api/types";

const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const;

const SEVERITY_STYLES: Record<string, string> = {
  CRITICAL: "bg-red-100 text-red-800 border-red-200",
  HIGH: "bg-orange-100 text-orange-800 border-orange-200",
  MEDIUM: "bg-amber-100 text-amber-800 border-amber-200",
  LOW: "bg-sky-100 text-sky-800 border-sky-200",
  INFO: "bg-zinc-100 text-zinc-700 border-zinc-200",
};

export function SeverityBadges({
  counts,
}: {
  counts: SeverityCounts | undefined;
}) {
  if (!counts) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  const entries = SEVERITY_ORDER.filter((level) => (counts[level] ?? 0) > 0);

  if (entries.length === 0) {
    return <span className="text-xs text-muted-foreground">None</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {entries.map((level) => (
        <Badge
          key={level}
          variant="outline"
          className={SEVERITY_STYLES[level]}
        >
          {level} {counts[level]}
        </Badge>
      ))}
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: string | undefined }) {
  const level = (severity ?? "INFO").toUpperCase();
  return (
    <Badge variant="outline" className={SEVERITY_STYLES[level] ?? SEVERITY_STYLES.INFO}>
      {level}
    </Badge>
  );
}
