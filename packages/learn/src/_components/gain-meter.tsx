import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const HALO = "shadow-[0_0_0_4px_color-mix(in_oklab,var(--success)_20%,transparent)]";

/**
 * A meter of what there was before plus what was just gained: the gain is the taller part with a
 * halo, so it reads as the new piece without a word. Each is a share of the whole, 0 to 1.
 * `arrives` fills the gain in once.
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
    <MeterParts
      as="span"
      className={cn("h-5 items-center gap-[3px]", className)}
      data-slot="gain-meter"
    >
      {had > 0 && <MeterPart as="span" className="bg-success h-3" weight={had} />}
      {gain > 0 && (
        <MeterPart
          as="span"
          className={cn("bg-success h-5", HALO, arrives && "animate-fill origin-left")}
          data-slot="gain-meter-gain"
          style={arrives ? { animationDelay: `${delayMs}ms` } : undefined}
          weight={gain}
        />
      )}
      {rest > 0 && <MeterPart as="span" className="h-3" weight={rest} />}
    </MeterParts>
  );
}
