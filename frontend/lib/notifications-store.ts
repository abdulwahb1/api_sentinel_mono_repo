export type AppNotification = {
  id: string;
  title: string;
  message: string;
  href?: string;
  createdAt: string;
  read: boolean;
  kind: "scan" | "info" | "alert";
};

const STORAGE_KEY = "api-sentinel-notifications";
const MAX_NOTIFICATIONS = 50;

function readStore(): AppNotification[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as AppNotification[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStore(items: AppNotification[]) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_NOTIFICATIONS)));
}

export function listNotifications(): AppNotification[] {
  return readStore().sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function unreadCount(): number {
  return readStore().filter((n) => !n.read).length;
}

export function addNotification(
  input: Omit<AppNotification, "id" | "createdAt" | "read"> & {
    id?: string;
    read?: boolean;
  },
) {
  const item: AppNotification = {
    id: input.id ?? crypto.randomUUID(),
    title: input.title,
    message: input.message,
    href: input.href,
    kind: input.kind,
    createdAt: new Date().toISOString(),
    read: input.read ?? false,
  };
  writeStore([item, ...readStore()]);
  window.dispatchEvent(new CustomEvent("api-sentinel:notifications"));
  return item;
}

export function markAllRead() {
  writeStore(readStore().map((n) => ({ ...n, read: true })));
  window.dispatchEvent(new CustomEvent("api-sentinel:notifications"));
}

export function markRead(id: string) {
  writeStore(
    readStore().map((n) => (n.id === id ? { ...n, read: true } : n)),
  );
  window.dispatchEvent(new CustomEvent("api-sentinel:notifications"));
}

export function notifyScanComplete({
  reportId,
  vulnerabilities,
  target,
  scanInconclusive,
}: {
  reportId: string;
  vulnerabilities: number;
  target?: string | null;
  scanInconclusive?: boolean;
}) {
  const title = scanInconclusive
    ? "Scan inconclusive — target unreachable"
    : vulnerabilities > 0
      ? `Scan found ${vulnerabilities} issue${vulnerabilities === 1 ? "" : "s"}`
      : "Scan complete — no issues";
  const message = target
    ? `Target ${target} — open the report for details.`
    : "Your security scan finished. Open the report for details.";

  return addNotification({
    kind: vulnerabilities > 0 ? "alert" : "scan",
    title,
    message,
    href: `/dashboard/history/${reportId}`,
  });
}
