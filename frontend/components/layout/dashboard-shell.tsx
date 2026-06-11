"use client";

import type { ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { NavBar } from "@/components/shared/nav-bar";
import { GlobalSearchProvider } from "@/components/shared/global-search";

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <GlobalSearchProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <main className="flex min-h-screen flex-col bg-secondary px-4">
            <NavBar />
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </GlobalSearchProvider>
  );
}
