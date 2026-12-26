"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/ui-utils";

/** Native select for forms whose values and change events are part of their
 * existing form contract. The browser supplies the keyboard and touch picker. */
export function NativeSelect({
  className,
  ...props
}: ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "tw:h-8 tw:max-w-full tw:min-w-0 tw:rounded-lg tw:border tw:border-input tw:bg-transparent tw:px-2.5 tw:text-sm tw:outline-none tw:transition-colors tw:focus-visible:border-ring tw:disabled:cursor-not-allowed tw:disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
