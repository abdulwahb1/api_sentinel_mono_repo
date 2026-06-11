"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  GitCompare,
  HelpCircle,
  LayoutDashboard,
  Settings,
  Upload,
} from "lucide-react";
import { apiFetchJson } from "@/lib/api/backend";
import type { HistoryItem, HistoryListResponse } from "@/lib/api/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type SearchItem = {
  id: string;
  label: string;
  description?: string;
  href: string;
  group: "Pages" | "Reports";
};

type GlobalSearchContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

const GlobalSearchContext = createContext<GlobalSearchContextValue | null>(null);

export function GlobalSearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <GlobalSearchContext.Provider value={{ open, setOpen }}>
      {children}
      <CommandPalette open={open} onOpenChange={setOpen} />
    </GlobalSearchContext.Provider>
  );
}

export function useGlobalSearch() {
  const ctx = useContext(GlobalSearchContext);
  if (!ctx) {
    throw new Error("useGlobalSearch must be used within GlobalSearchProvider");
  }
  return ctx;
}

const STATIC_ITEMS: SearchItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Overview and charts",
    href: "/dashboard",
    group: "Pages",
  },
  {
    id: "upload",
    label: "Upload API",
    description: "Upload OpenAPI / Swagger spec",
    href: "/dashboard/upload-api",
    group: "Pages",
  },
  {
    id: "inventory",
    label: "API inventory",
    description: "Uploaded specs and last scans",
    href: "/dashboard/inventory",
    group: "Pages",
  },
  {
    id: "history",
    label: "Scan history",
    description: "Past security reports",
    href: "/dashboard/history",
    group: "Pages",
  },
  {
    id: "compare",
    label: "Compare scans",
    description: "Diff two reports",
    href: "/dashboard/history/compare",
    group: "Pages",
  },
  {
    id: "settings",
    label: "Settings",
    href: "/dashboard/settings",
    group: "Pages",
  },
  {
    id: "help",
    label: "Help",
    href: "/dashboard/help",
    group: "Pages",
  },
];

function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiFetchJson<HistoryListResponse>("/api/history?limit=30")
      .then(({ data }) => {
        if (!cancelled) {
          setHistory(data.items ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHistory([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const reportItems = useMemo<SearchItem[]>(() => {
    return history.map((item) => ({
      id: item.id,
      label: item.target_base_url || `Report ${item.id.slice(0, 8)}`,
      description: `${item.vulnerabilities_total ?? 0} issues · ${item.endpoints_total ?? 0} endpoints`,
      href: `/dashboard/history/${item.id}`,
      group: "Reports" as const,
    }));
  }, [history]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [...STATIC_ITEMS, ...reportItems];
    if (!q) {
      return all;
    }
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    );
  }, [query, reportItems]);

  const groups = useMemo(() => {
    const map = new Map<string, SearchItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return map;
  }, [filtered]);

  const navigate = useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery("");
      router.push(href);
    },
    [onOpenChange, router],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-4 py-3">
          <DialogTitle className="sr-only">Global search</DialogTitle>
          <DialogDescription className="sr-only">
            Search pages and scan reports
          </DialogDescription>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages, reports, targets…"
            className="w-full border-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </DialogHeader>
        <div className="max-h-80 overflow-y-auto p-2">
          {loading && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Loading reports…
            </p>
          )}
          {!loading && filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No results for &ldquo;{query}&rdquo;
            </p>
          )}
          {Array.from(groups.entries()).map(([group, items]) => (
            <div key={group} className="mb-2">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {group}
              </p>
              <ul>
                {items.map((item) => (
                  <li key={`${group}-${item.id}`}>
                    <button
                      type="button"
                      onClick={() => navigate(item.href)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted",
                      )}
                    >
                      <PageIcon group={item.group} label={item.label} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.label}</span>
                        {item.description && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {item.description}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PageIcon({ group, label }: { group: SearchItem["group"]; label: string }) {
  const className = "mt-0.5 size-4 shrink-0 text-muted-foreground";
  if (group === "Reports") {
    return <FileText className={className} />;
  }
  if (label.includes("Dashboard")) {
    return <LayoutDashboard className={className} />;
  }
  if (label.includes("Upload")) {
    return <Upload className={className} />;
  }
  if (label.includes("Compare")) {
    return <GitCompare className={className} />;
  }
  if (label.includes("Settings")) {
    return <Settings className={className} />;
  }
  if (label.includes("Help")) {
    return <HelpCircle className={className} />;
  }
  return <FileText className={className} />;
}
