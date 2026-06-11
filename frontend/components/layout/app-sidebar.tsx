"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  FileText,
  LogOut,
  Settings,
  HelpCircle,
  Upload,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { signOutAndRedirect } from "@/lib/auth/sign-out";
import {
  ChartPie,
  Tag,
  Megaphone,
  MapPin,
  Users,
  Map,
  ChartNoAxesColumnIncreasing,
  Building,
  Activity,
  RadioTower,
  Database,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: ChartPie, showBadge: false },
  {
    label: "Upload API",
    href: "/dashboard/upload-api",
    icon: Upload,
    showBadge: false,
  },
  {
    label: "History",
    href: "/dashboard/history",
    icon: FileText,
    showBadge: false,
  },
];

const otherItems = [
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Help", href: "/dashboard/help", icon: HelpCircle },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar className="sidebar-active-iq">
      <div className="pointer-events-none absolute -top-32 -left-32 w-[380px]">
        <Image
          src="/gradients/lightblue-gradient.png"
          alt=""
          width={400}
          height={400}
          priority
          aria-hidden="true"
        />
      </div>
      <SidebarHeader className="relative overflow-hidden border-b border-sidebar-border px-4 py-4">
        <Link
          href="/dashboard"
          className="relative flex items-start gap-2 font-semibold text-sidebar-foreground py-2"
        >
          <Image
            src="/api-sentinel-logo-1.png"
            alt="API Sentinel"
            width={120}
            height={100}
            className="object-contain"
            priority
          />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Main</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={
                      pathname === item.href ||
                      (item.href !== "/dashboard" &&
                        pathname.startsWith(`${item.href}/`))
                    }
                    className="px-4 py-5"
                  >
                    <Link
                      href={item.href}
                      className="flex items-center justify-between w-full"
                    >
                      <div className="flex items-center gap-2">
                        <item.icon className="size-4 shrink-0" />
                        <span className="text-md font-semibold">
                          {item.label}
                        </span>
                      </div>
                      {item.showBadge && <Badge>Live</Badge>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Other</SidebarGroupLabel>
          <SidebarGroupContent>
            {otherItems.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={pathname === item.href}
                  className="px-4 py-5"
                >
                  <Link
                    href={item.href}
                    className="flex items-center justify-between w-full"
                  >
                    <div className="flex items-center gap-2">
                      <item.icon className="size-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => void signOutAndRedirect()}>
              <LogOut className="size-4" />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
