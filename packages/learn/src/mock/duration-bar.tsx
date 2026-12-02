import { cn } from "@zoonk/ui/lib/utils";

const MINUTES_PER_HOUR = 60;

/**
 * A mock's length drawn to scale against the longest one beside it (`longest`), cut at each hour,
 * so a few options compare at a glance. `strong` is the one mock a page is about.
 */
export function DurationBar({
  className,
  longest,
  minutes,
  strong = false,
}: {
  className?: string;
  longest: number;
  minutes: number;
  strong?: boolean;
}) {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;

  const parts = [
    ...Array.from({ length: hours }, () => MINUTES_PER_HOUR),
    ...(rest > 0 ? [rest] : []),
  ];

  const share = longest > 0 ? Math.min(1, minutes / longest) : 1;

  return (
    <span
      aria-hidden="true"
      className={cn("flex h-1.5 gap-0.5 overflow-hidden rounded-full", className)}
      data-slot="duration-bar"
      style={{ width: `${share * 100}%` }}
    >
      {parts.map((part, index) => (
        <span
          className={cn(strong ? "bg-foreground/65" : "bg-foreground/25", "min-w-px")}
          // oxlint-disable-next-line react/no-array-index-key -- Hours are positions, not items.
          key={index}
          style={{ flexGrow: part }}
        />
      ))}
    </span>
  );
}
