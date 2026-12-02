import { beltColorClasses } from "@zoonk/ui/components/belt-indicator";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";

const LEVELS_PER_BELT = 10;

/** A white tick would vanish on the page, so it's ink. */
function tickClass(color: BeltColor): string {
  return color === "white" ? "bg-foreground/70" : beltColorClasses[color];
}

/**
 * A belt's ten levels as ticks, filled up to `level`. `filling` is how many of the last ones fill in
 * as they're earned, and `marked` rings those, where the screen is about them.
 */
export function BeltTicks({
  className,
  color,
  delayMs = 0,
  filling = 0,
  level,
  marked = false,
}: {
  className?: string;
  color: BeltColor;
  delayMs?: number;
  filling?: number;
  level: number;
  marked?: boolean;
}) {
  return (
    <MeterParts as="span" className={className} data-slot="belt-ticks">
      {Array.from({ length: LEVELS_PER_BELT }, (_, index) => {
        const fills = index >= level - filling && index < level;

        return (
          <MeterPart
            as="span"
            className={cn(
              index < level && !fills && tickClass(color),
              fills && "relative",
              fills && !marked && "overflow-hidden",
            )}
            key={index}
          >
            {fills && marked && (
              <span
                className={cn("absolute -inset-1 rounded-[inherit] opacity-35", tickClass(color))}
              />
            )}
            {fills && (
              <span
                className={cn(
                  "animate-fill absolute inset-0 origin-left rounded-[inherit]",
                  tickClass(color),
                )}
                style={{ animationDelay: `${delayMs}ms` }}
              />
            )}
          </MeterPart>
        );
      })}
    </MeterParts>
  );
}
