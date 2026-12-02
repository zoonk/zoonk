import { Belt } from "@zoonk/ui/components/belt";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";

/** A belt as a row's mark. `arrives` is the one beat it settles in on, after `delayMs`. */
export function BeltBadge({
  arrives = null,
  className,
  color,
}: {
  arrives?: { delayMs: number } | null;
  className?: string;
  color: BeltColor;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex w-10 shrink-0", arrives && "animate-settle", className)}
      data-slot="belt-badge"
      style={arrives ? { animationDelay: `${arrives.delayMs}ms` } : undefined}
    >
      <Belt className="w-full" color={color} />
    </span>
  );
}
