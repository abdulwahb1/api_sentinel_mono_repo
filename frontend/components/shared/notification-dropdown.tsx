"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SecondaryActionButton } from "./secondary-action-button";
import {
  listNotifications,
  markAllRead,
  markRead,
  unreadCount,
  type AppNotification,
} from "@/lib/notifications-store";
import { cn } from "@/lib/utils";

function formatRelativeTime(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) {
    return "Just now";
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function kindStyles(kind: AppNotification["kind"]) {
  if (kind === "alert") {
    return "bg-red-50 text-red-600";
  }
  if (kind === "scan") {
    return "bg-emerald-50 text-emerald-600";
  }
  return "bg-blue-50 text-blue-600";
}

const NotificationDropdown = () => {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    setItems(listNotifications());
    setUnread(unreadCount());
  }, []);

  useEffect(() => {
    refresh();
    function onUpdate() {
      refresh();
    }
    window.addEventListener("api-sentinel:notifications", onUpdate);
    return () => window.removeEventListener("api-sentinel:notifications", onUpdate);
  }, [refresh]);

  const unreadItems = useMemo(
    () => items.filter((item) => !item.read),
    [items],
  );

  function renderList(list: AppNotification[]) {
    if (list.length === 0) {
      return (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No notifications yet. Run a scan to see updates here.
        </p>
      );
    }

    return list.map((item) => {
      const content = (
        <div className="flex gap-3 py-3">
          <span
            className={cn(
              "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              kindStyles(item.kind),
            )}
          >
            {item.kind === "alert" ? "!" : item.kind === "scan" ? "✓" : "i"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-foreground">{item.title}</p>
            <p className="text-xs text-muted-foreground">{item.message}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {formatRelativeTime(item.createdAt)}
            </p>
          </div>
          {!item.read && (
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
          )}
        </div>
      );

      if (item.href) {
        return (
          <Link
            key={item.id}
            href={item.href}
            onClick={() => markRead(item.id)}
            className="block hover:bg-muted/50"
          >
            {content}
          </Link>
        );
      }

      return (
        <button
          key={item.id}
          type="button"
          onClick={() => markRead(item.id)}
          className="block w-full text-left hover:bg-muted/50"
        >
          {content}
        </button>
      );
    });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <div className="relative">
          <SecondaryActionButton
            iconSrc="/icons/BellRinging.png"
            iconAlt="Notifications"
            className="p-2"
            iconClassName="mr-0"
            aria-label="Open notifications"
          />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </div>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <Tabs defaultValue="all">
          <div className="border-b px-4 py-3">
            <div className="mb-2 flex items-center justify-between">
              <h1 className="text-base font-semibold text-foreground">
                Notifications
              </h1>
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-medium text-primary hover:underline"
              >
                Mark all read
              </button>
            </div>
            <TabsList className="gap-2 bg-transparent">
              <TabsTrigger value="all" className="px-3 py-2 text-xs font-medium">
                All
              </TabsTrigger>
              <TabsTrigger value="unread" className="px-3 py-2 text-xs font-medium">
                Unread
              </TabsTrigger>
            </TabsList>
          </div>
          <div className="max-h-96 divide-y overflow-y-auto px-2 text-sm">
            <TabsContent value="all">{renderList(items)}</TabsContent>
            <TabsContent value="unread">{renderList(unreadItems)}</TabsContent>
          </div>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationDropdown;
