import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * A meter of what there was before plus what was just gained, each a share of the whole, 0 to 1.
 * The gain is the lighter part, so it reads as the new piece without a word. `arrives` fills it in
 * once.
 */
export function GainMeter({
  arrives = false,
  before,
  className,
  delayMs = 0,
  gained,
}: {
  arrives?: boolean;
  before: number;
  className?: string;
  delayMs?: number;
  gained: number;
}) {
  const had = Math.min(1, Math.max(0, before));
  const gain = Math.min(1 - had, Math.max(0, gained));
  const rest = 1 - had - gain;

  return (
    <MeterParts as="span" className={cn("h-2 gap-0.5", className)} data-slot="gain-meter">
      {had > 0 && <MeterPart as="span" className="bg-success h-2" weight={had} />}
      {gain > 0 && (
        <MeterPart
          as="span"
          className={cn(
            "bg-success/45 h-2",
            arrives && "animate-fill origin-left rtl:origin-right",
          )}
          data-slot="gain-meter-gain"
          style={arrives ? { animationDelay: `${delayMs}ms` } : undefined}
          weight={gain}
        />
      )}
      {rest > 0 && <MeterPart as="span" className="h-2" weight={rest} />}
    </MeterParts>
  );
}
