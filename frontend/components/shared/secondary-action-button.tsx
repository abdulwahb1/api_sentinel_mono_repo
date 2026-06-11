import type { ReactNode } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type BaseActionButtonProps = React.ComponentProps<typeof Button> & {
  label?: string;
  /** Image source for icon (kept for backwards compatibility) */
  iconSrc?: string;
  iconAlt?: string;
  /** Optional React icon component instead of an image */
  icon?: ReactNode;
  className?: string;
  iconClassName?: string;
};

export function SecondaryActionButton({
  label,
  iconSrc,
  iconAlt = label,
  icon,
  className,
  iconClassName,
  ...buttonProps
}: BaseActionButtonProps) {
  const renderedIcon = icon ? (
    <span className={cn("inline-block mr-1", iconClassName)}>{icon}</span>
  ) : iconSrc ? (
    <Image
      src={iconSrc}
      alt={label || iconAlt || "icon"}
      width={20}
      height={16}
      className={cn("inline-block mr-1", iconClassName)}
    />
  ) : null;

  return (
    <Button
      variant="outline"
      {...buttonProps}
      className={cn(
        "flex items-center gap-1 rounded-lg border border-primary/12 bg-transparent py-6 text-sm font-medium text-primary hover:bg-primary/5 hover:text-black",
        className,
      )}
    >
      {renderedIcon}
      {label}
    </Button>
  );
}
