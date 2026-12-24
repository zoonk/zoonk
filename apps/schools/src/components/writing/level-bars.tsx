"use client";

import { TOP_LEVEL } from "@zoonk/core/schools/writing/writing-points";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const LEVELS = Array.from({ length: TOP_LEVEL }, (_, index) => index + 1);

const BAR_CLASS = "h-2 rounded-xs forced-color-adjust-none";

/** How much of a point is there, as bars and never as a number: a mark is another page's. */
export function LevelBars({ className, level }: { className?: string; level: number | null }) {
  const t = useExtracted();

  return (
    <span className={cn("flex shrink-0 gap-1", className)}>
      <span className="sr-only">
        {level === null
          ? t({
              description: "A point of a rubric nobody has read a text for.",
              message: "Not read yet",
            })
          : t("{level, number} of {top, number}", { level, top: TOP_LEVEL })}
      </span>
      {LEVELS.map((one) => (
        <span
          aria-hidden="true"
          className={cn(
            BAR_CLASS,
            "w-6",
            level !== null && one <= level ? "bg-foreground" : "bg-surface-3",
          )}
          key={one}
        />
      ))}
    </span>
  );
}

/** The same bars to press. Pressing the one that's set takes it back. */
export function LevelPicker({
  label,
  level,
  onPick,
}: {
  label: string;
  level: number | null;
  onPick: (level: number | null) => void;
}) {
  const t = useExtracted();

  return (
    <div aria-label={label} className="flex gap-1" role="group">
      {LEVELS.map((one) => (
        <button
          aria-label={t("{level, number} of {top, number}", { level: one, top: TOP_LEVEL })}
          aria-pressed={level === one}
          className="focus-visible:ring-ring/50 group flex h-11 flex-1 items-center rounded-lg px-0.5 outline-none focus-visible:ring-[3px]"
          key={one}
          onClick={() => onPick(level === one ? null : one)}
          type="button"
        >
          <span
            aria-hidden="true"
            className={cn(
              BAR_CLASS,
              "h-3 w-full transition-colors",
              level !== null && one <= level
                ? "bg-foreground"
                : "bg-surface-3 group-hover:bg-muted-foreground/40",
            )}
          />
        </button>
      ))}
    </div>
  );
}
