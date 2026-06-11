import React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SecondaryActionButton } from "./secondary-action-button";
const NotificationDropdown = () => {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <SecondaryActionButton
          iconSrc="/icons/BellRinging.png"
          iconAlt="Notifications"
          className="p-2"
          iconClassName="mr-0"
          aria-label="Open notifications"
        />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <h1 className="text-base font-semibold text-foreground">
              Notifications
            </h1>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Tabs defaultValue="all">
              <TabsList className="gap-2 bg-transparent">
                <TabsTrigger
                  value="all"
                  className="text-xs font-medium text-foreground px-3 py-2"
                >
                  All
                </TabsTrigger>
                <TabsTrigger
                  value="unread"
                  className="text-xs font-medium text-foreground px-3 py-2"
                >
                  Unread
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <button className="text-xs font-medium text-primary hover:underline">
              Mark all as read
            </button>
          </div>
        </div>

        <div className="max-h-96 divide-y overflow-y-auto px-4 py-2 text-sm">
          <div className="flex gap-3 py-3">
            <span className="mt-1 h-8 w-8 shrink-0 rounded-full bg-red-50 text-center text-xs font-semibold text-red-500 leading-8">
              !
            </span>
            <div className="flex-1">
              <p className="font-medium text-foreground">Fraud Alert</p>
              <p className="text-xs text-muted-foreground">
                Fraud flagged on submission by Agent Kamran at Mall Road
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                5 minutes ago
              </p>
            </div>
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
          </div>

          <div className="flex gap-3 py-3">
            <span className="mt-1 h-8 w-8 shrink-0 rounded-full bg-blue-50 text-center text-xs font-semibold text-blue-500 leading-8">
              N
            </span>
            <div className="flex-1">
              <p className="font-medium text-foreground">New Submissions</p>
              <p className="text-xs text-muted-foreground">
                15 new submissions received for Campaign: Pepsi Summer
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                15 minutes ago
              </p>
            </div>
          </div>

          <div className="flex gap-3 py-3">
            <span className="mt-1 h-8 w-8 shrink-0 rounded-full bg-emerald-50 text-center text-xs font-semibold text-emerald-500 leading-8">
              A
            </span>
            <div className="flex-1">
              <p className="font-medium text-foreground">Agent Activity</p>
              <p className="text-xs text-muted-foreground">
                Agent Sara Ahmed checked in at Dolmen Mall, Clifton
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                32 minutes ago
              </p>
            </div>
          </div>
        </div>

        <div className="border-t px-4 py-3 text-center text-xs font-medium text-primary hover:underline">
          View all notifications
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationDropdown;
