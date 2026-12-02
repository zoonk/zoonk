import { beltColorClasses } from "@zoonk/ui/components/belt-indicator";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";

const LIGHT_BELTS: ReadonlySet<BeltColor> = new Set(["white", "yellow", "orange"]);

const SIZE_CLASS = {
  row: "size-10 text-base",
  stage:
    "size-32 text-[2.75rem] tracking-[-0.04em] lg:size-44 lg:text-[4rem] [@media(height<36em)]:size-20 [@media(height<36em)]:text-3xl",
} as const;

/**
 * A level's number on its belt's color. `size="stage"` is a story screen's object. `arrives` is the
 * one beat it settles in on, after `delayMs`.
 */
export function BeltBadge({
  arrives = null,
  className,
  color,
  level,
  size = "row",
}: {
  arrives?: { delayMs: number } | null;
  className?: string;
  color: BeltColor;
  level: number;
  size?: keyof typeof SIZE_CLASS;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold tabular-nums",
        "ring-1 ring-black/10 ring-inset dark:ring-white/10",
        SIZE_CLASS[size],
        arrives && "animate-settle",
        beltColorClasses[color],
        LIGHT_BELTS.has(color) ? "text-black/80" : "text-white",
        className,
      )}
      data-slot="belt-badge"
      style={arrives ? { animationDelay: `${arrives.delayMs}ms` } : undefined}
    >
      {level}
    </span>
  );
}
