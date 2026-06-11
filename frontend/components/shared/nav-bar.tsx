"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { signOutAndRedirect } from "@/lib/auth/sign-out";
import { createClient } from "@/lib/supabase/client";
import { LogOut, Settings } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { PrimaryActionButton } from "./primary-action-button";
import { SearchBar } from "./search-bar";
import NotificationDropdown from "./notification-dropdown";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type UserInfo = {
  name: string;
  email: string;
};

export function NavBar() {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  useEffect(() => {
    const supabase = createClient();

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserInfo(null);
        return;
      }

      const metadata = user.user_metadata as Record<string, unknown> | undefined;
      const fullName =
        typeof metadata?.full_name === "string" ? metadata.full_name : "";
      const name = fullName || user.email?.split("@")[0] || "User";

      setUserInfo({
        name,
        email: user.email ?? "",
      });
    }

    void loadUser();
  }, []);

  return (
    <div className="mb-4 flex items-center justify-between rounded-xl border bg-card px-4 py-3 shadow-sm">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SidebarTrigger className="shrink-0" />
        <SearchBar />
      </div>

      <div className="ml-4 flex items-center gap-1">
        <ThemeToggle className="mr-1" />
        <div className="flex items-center gap-2">
          <PrimaryActionButton
            iconSrc="/icons/plus.png"
            iconAlt="add"
            className="p-2"
            iconClassName="mr-0"
          />
          <NotificationDropdown />
        </div>

        <div className="flex items-center gap-2 rounded-full">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-label="Open account menu"
              >
                <div className="relative h-8 w-8 bg-[#E4E4E7]">
                  <Image
                    src="/Avatar.png"
                    alt="User avatar"
                    fill
                    sizes="32px"
                    className="object-cover"
                  />
                  <div className="border-3 border-white bg-[#38C793] w-3 h-3 rounded-full absolute bottom-0 -right-1" />
                </div>
                <div className="flex flex-col leading-tight text-left">
                  <span className="text-sm font-medium text-[#18181B]">
                    {userInfo?.name ?? "Loading..."}
                  </span>
                  <span className="text-[11px] text-[#71717A]">
                    {userInfo?.email ?? ""}
                  </span>
                </div>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  className="h-4 w-4 text-[#71717A]"
                >
                  <path
                    d="M6 8l4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-40 p-2 text-sm">
              <Link
                href="/dashboard/settings"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-muted rounded-md"
              >
                <Settings className="h-4 w-4 text-muted-foreground" />
                <span>Settings</span>
              </Link>
              <button
                type="button"
                onClick={() => void signOutAndRedirect()}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-destructive hover:bg-muted rounded-md"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}
