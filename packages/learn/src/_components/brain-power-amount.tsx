"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { BrainIcon, CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";

/**
 * The Brain Power a task or the day's missions give, wherever it's offered: its mark and number in
 * Brain Power's violet, then its short form ("BP"), on the line it sits in; screen readers hear the
 * unit's full name. Earned, the number is a chip.
 */
export function BrainPowerAmount({ earned = false, points }: { earned?: boolean; points: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5" data-slot="brain-power-amount">
      <span className="sr-only">
        {t.rich("<number>+{points}</number> <words>Brain Power</words>", {
          number: (chunks) => chunks,
          points: format.number(points),
          words: (chunks) => chunks,
        })}
      </span>
      {/* Earned, the chip is `brain-text`: the page's color on `brain` is under AA in light. */}
      <span
        aria-hidden="true"
        className={cn(
          "flex items-center gap-1 font-mono font-normal tabular-nums",
          earned
            ? "bg-brain-text text-background rounded-sm py-0.5 pr-1.5 pl-1"
            : "text-brain-text",
        )}
      >
        {earned ? (
          <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
        ) : (
          <BrainIcon aria-hidden="true" className="text-brain relative -inset-s-px size-3.5" />
        )}
        {`+${format.number(points)}`}
      </span>
      <span aria-hidden="true" className="text-muted-foreground font-sans">
        {t({
          description:
            "Brain Power's short form after an amount, as in “+50 BP”. Use the short form the style guide gives.",
          message: "BP",
        })}
      </span>
    </span>
  );
}
