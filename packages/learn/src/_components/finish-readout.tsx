"use client";

import { cn } from "@zoonk/ui/lib/utils";

const READOUT_SIZE = {
  line: { figure: "text-2xl leading-tight", root: "gap-1" },
  stage: {
    figure:
      "flex h-11 items-center justify-center whitespace-nowrap text-(length:--readout-size,2.75rem) lg:h-14",
    root: "items-center gap-1.5",
  },
} as const;

/**
 * A figure over the words that say what it counts. `size="stage"` is a story screen's readout
 * (`StageReadouts`): the figure large in a 44px line, so a number, a row of marks and a time stand
 * level.
 */
export function Readout({
  children,
  className,
  label,
  size = "line",
}: {
  children: React.ReactNode;
  className?: string;
  label: React.ReactNode;
  size?: keyof typeof READOUT_SIZE;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col", READOUT_SIZE[size].root, className)}
      data-slot="readout"
    >
      <span className={cn("text-readout", READOUT_SIZE[size].figure)}>{children}</span>
      <span
        className={cn(
          "text-muted-foreground text-xs leading-snug",
          size === "stage" && "lg:text-sm",
        )}
      >
        {label}
      </span>
    </div>
  );
}
