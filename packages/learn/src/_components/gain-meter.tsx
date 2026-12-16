import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const HALO = "shadow-[0_0_0_4px_color-mix(in_oklab,var(--success)_20%,transparent)]";

const SIZE = {
  line: { bar: "h-2", gain: "bg-success/45 h-2", root: "h-2 gap-0.5" },
  stage: {
    bar: "h-3",
    gain: cn("bg-success h-5 min-w-1.5", HALO),
    root: "h-5 items-center gap-[3px]",
  },
} as const;

/**
 * A meter of what there was before plus what was just gained, each a share of the whole, 0 to 1.
 * On a story screen (`size="stage"`) the gain is the taller part with a halo; in a column
 * (`size="line"`) it's the lighter part at the meter's own height. Either way it reads as the new
 * piece without a word. `arrives` fills the gain in once.
 */
export function GainMeter({
  arrives = false,
  before,
  className,
  delayMs = 0,
  gained,
  size = "stage",
}: {
  arrives?: boolean;
  before: number;
  className?: string;
  delayMs?: number;
  gained: number;
  size?: keyof typeof SIZE;
}) {
  const had = Math.min(1, Math.max(0, before));
  const gain = Math.min(1 - had, Math.max(0, gained));
  const rest = 1 - had - gain;
  const look = SIZE[size];

  return (
    <MeterParts as="span" className={cn(look.root, className)} data-slot="gain-meter">
      {had > 0 && <MeterPart as="span" className={cn("bg-success", look.bar)} weight={had} />}
      {gain > 0 && (
        <MeterPart
          as="span"
          className={cn(look.gain, arrives && "animate-fill origin-left rtl:origin-right")}
          data-slot="gain-meter-gain"
          style={arrives ? { animationDelay: `${delayMs}ms` } : undefined}
          weight={gain}
        />
      )}
      {rest > 0 && <MeterPart as="span" className={look.bar} weight={rest} />}
    </MeterParts>
  );
}
