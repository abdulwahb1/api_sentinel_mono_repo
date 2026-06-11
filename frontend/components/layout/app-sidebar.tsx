"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChartPie,
  ChevronUp,
  FileText,
  GitCompare,
  HelpCircle,
  LogOut,
  Plus,
  Settings,
  Upload,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { signOutAndRedirect } from "@/lib/auth/sign-out";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: ChartPie },
  { label: "Upload API", href: "/dashboard/upload-api", icon: Upload },
  { label: "Scan history", href: "/dashboard/history", icon: FileText },
  { label: "Compare scans", href: "/dashboard/history/compare", icon: GitCompare },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Help", href: "/dashboard/help", icon: HelpCircle },
];

function isNavActive(pathname: string, href: string) {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }
  if (href === "/dashboard/history") {
    return (
      pathname === "/dashboard/history" ||
      (pathname.startsWith("/dashboard/history/") &&
        !pathname.startsWith("/dashboard/history/compare"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar() {
  const pathname = usePathname();
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        setUserName("");
        setUserEmail("");
        return;
      }
      const metadata = user.user_metadata as Record<string, unknown> | undefined;
      const fullName =
        typeof metadata?.full_name === "string" ? metadata.full_name : "";
      setUserName(fullName || user.email?.split("@")[0] || "User");
      setUserEmail(user.email ?? "");
    });
  }, []);

  return (
    <Sidebar className="sidebar-active-iq">
      <SidebarHeader className="space-y-3 border-b border-sidebar-border px-3 py-4">
        <Link href="/dashboard" className="block px-1">
          <Image
            src="/api-sentinel-logo-1.png"
            alt="API Sentinel"
            width={112}
            height={32}
            className="object-contain object-left"
            priority
          />
        </Link>
        <Button asChild size="sm" className="w-full">
          <Link href="/dashboard/upload-api">
            <Plus className="size-4" />
            New scan
          </Link>
        </Button>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {navItems.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <SidebarMenuItem key={item.href} className="relative">
                    {active && (
                      <span
                        aria-hidden
                        className="absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-full bg-primary"
                      />
                    )}
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={cn(
                        "h-9 rounded-md px-3 text-sm font-normal",
                        "data-[active=true]:bg-primary/[0.07] data-[active=true]:font-medium data-[active=true]:text-foreground data-[active=true]:shadow-none",
                        !active && "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Link href={item.href} className="flex items-center gap-2.5">
                        <item.icon
                          className={cn(
                            "size-4 shrink-0",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Account menu"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {userName.slice(0, 1).toUpperCase() || "?"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {userName || "Account"}
                </span>
                {userEmail && (
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {userEmail}
                  </span>
                )}
              </span>
              <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-56 p-1">
            <Link
              href="/dashboard/settings"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted"
            >
              <Settings className="size-4 text-muted-foreground" />
              Settings
            </Link>
            <button
              type="button"
              onClick={() => void signOutAndRedirect()}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive hover:bg-muted"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
          </PopoverContent>
        </Popover>
      </SidebarFooter>
    </Sidebar>
  );
}
