"use client";

import React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalSearch } from "@/components/shared/global-search";

type SearchBarProps = {
  shortcutLabel?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
};

export function SearchBar({
  shortcutLabel = true,
  className,
  inputClassName,
  placeholder = "Search pages and reports…",
}: SearchBarProps) {
  const { setOpen } = useGlobalSearch();

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={cn(
        "flex max-w-xs flex-1 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-left",
        className,
      )}
      aria-label="Open search"
    >
      <Search className="h-5 w-5 shrink-0 text-[#A1A1AA]" />
      <span
        className={cn(
          "h-6 w-full text-sm text-[#A1A1AA]",
          inputClassName,
        )}
      >
        {placeholder}
      </span>
      {shortcutLabel && (
        <div className="ml-2 flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] leading-tight text-[#71717A]">
          <span className="font-mono">⌘</span>
          <span>K</span>
        </div>
      )}
    </button>
  );
}
