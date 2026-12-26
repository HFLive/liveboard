import type { ComponentProps } from "react";
import { cn } from "@/lib/ui-utils";

export function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "tw:block tw:animate-pulse tw:rounded-md tw:bg-muted",
        className,
      )}
      {...props}
    />
  );
}
