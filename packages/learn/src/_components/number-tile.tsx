import { cn } from "@zoonk/ui/lib/utils";

/**
 * The next stage's number on an ink tile, leading the card that names it. The card's words say the
 * number for screen readers.
 */
export function NumberTile({ className, value }: { className?: string; value: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-foreground text-background flex h-6 min-w-6 shrink-0 items-center justify-center rounded-sm px-1 font-mono text-xs leading-none font-semibold tabular-nums",
        className,
      )}
      data-slot="number-tile"
    >
      {value}
    </span>
  );
}
