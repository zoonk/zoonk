"use client";

import { TOP_LEVEL } from "@zoonk/core/schools/writing/writing-points";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const LEVELS = Array.from({ length: TOP_LEVEL }, (_, index) => index + 1);

/** How much of a point is there, as bars and never as a number: a mark is another page's. */
export function LevelBars({
  level,
  size = "row",
}: {
  level: number | null;
  size?: "row" | "step";
}) {
  const t = useExtracted();

  return (
    <span
      className={cn(
        "flex shrink-0",
        size === "row" ? "gap-1 [--bar-width:--spacing(6)]" : "gap-0.5 [--bar-width:--spacing(3)]",
      )}
    >
      <span className="sr-only">
        {level === null
          ? t({
              description:
                "Beside a point of a rubric the teacher left out, when they try to send a text graded on the others.",
              message: "Not graded yet",
            })
          : t("{level, number} of {top, number}", { level, top: TOP_LEVEL })}
      </span>
      {LEVELS.map((one) => (
        <span
          aria-hidden="true"
          className={cn(
            "h-2 w-(--bar-width) rounded-xs forced-color-adjust-none",
            level !== null && one <= level ? "bg-foreground" : "bg-surface-3",
          )}
          key={one}
        />
      ))}
    </span>
  );
}
