import React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

type SearchBarProps = React.InputHTMLAttributes<HTMLInputElement> & {
  shortcutLabel?: boolean;
  className?: string; // container
  inputClassName?: string;
};

export function SearchBar({
  shortcutLabel = true,
  className,
  inputClassName,
  placeholder = "Search...",
  ...inputProps
}: SearchBarProps) {
  return (
    <div
      className={cn(
        "flex flex-1 max-w-xs items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2",
        className,
      )}
    >
      <Search className="h-5 w-5 text-[#A1A1AA] shrink-0" />
      <input
        {...inputProps}
        placeholder={placeholder}
        className={cn(
          "h-6 w-full border-none bg-transparent text-sm text-foreground placeholder:text-[#A1A1AA] outline-none focus-visible:outline-none",
          inputClassName,
        )}
      />
      {shortcutLabel && (
        <div className="ml-2 flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] leading-tight text-[#71717A]">
          <span className="font-mono">⌘</span>
          <span>K</span>
        </div>
      )}
    </div>
  );
}
