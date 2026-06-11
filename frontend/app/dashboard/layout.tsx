import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { NavBar } from "@/components/shared/nav-bar";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex flex-col bg-secondary px-4 h-screen">
          {/* nav bar */}
          <NavBar />
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
