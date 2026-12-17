import { cn } from "@zoonk/ui/lib/utils";

/**
 * A numbered part of a path, such as a plan's stage, as its number on a small tile: filled in ink
 * where the learner is, quiet everywhere else. The row's title says the number for screen readers.
 */
export function NumberTile({
  className,
  current = false,
  value,
}: {
  className?: string;
  current?: boolean;
  value: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-sm px-1 font-mono text-xs leading-none font-semibold tabular-nums",
        current ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
        className,
      )}
      data-current={current || undefined}
      data-slot="number-tile"
    >
      {value}
    </span>
  );
}
