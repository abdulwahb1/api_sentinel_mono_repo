import { Badge } from "@/components/ui/badge";
import type { SeverityCounts } from "@/lib/api/types";

export const SEVERITY_ORDER = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "INFO",
] as const;

export type SeverityLevel = (typeof SEVERITY_ORDER)[number];

export const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

export const SEVERITY_STYLES: Record<string, string> = {
  CRITICAL: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  HIGH: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900",
  MEDIUM: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  LOW: "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
  INFO: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/50 dark:text-zinc-300 dark:border-zinc-700",
};

export const SEVERITY_BAR_COLORS: Record<string, string> = {
  CRITICAL: "bg-red-500",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-amber-500",
  LOW: "bg-sky-500",
  INFO: "bg-zinc-400",
};

export const SEVERITY_RING_COLORS: Record<string, string> = {
  CRITICAL: "ring-red-500/30",
  HIGH: "ring-orange-500/30",
  MEDIUM: "ring-amber-500/30",
  LOW: "ring-sky-500/30",
  INFO: "ring-zinc-400/30",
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
