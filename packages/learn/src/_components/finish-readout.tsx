"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { getMonthYearParts } from "@zoonk/utils/date-format";
import { useAppLocale } from "../_utils/locale";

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

/** The month big, its year small with its own unit ("2026년"), in the locale's order. */
export function MonthYear({ isoDate }: { isoDate: string }) {
  const locale = useAppLocale();

  return getMonthYearParts({ isoDate, locale }).map((part, index) =>
    part.small ? (
      // oxlint-disable-next-line react/no-array-index-key -- the parts are fixed for this date
      <span className="text-muted-foreground text-compact font-medium tracking-normal" key={index}>
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}
