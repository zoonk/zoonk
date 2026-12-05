import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const PERCENT = 100;

export type PhasePart = {
  /** The phase the learner is in: its done share is drawn lighter, on a darker track. */
  current?: boolean;
  key: number | string;
  /** How much of the phase is done, 0 to 1. */
  share?: number;
  /** A phase the time left can't cover: an outline of dashes, with nothing to fill. */
  uncovered?: boolean;
  /** The phase's size beside the others, such as its days. */
  weight: number;
};

/** A plan's phases as one meter: a part per phase, as wide as the phase is long, filled as far as it's done. */
export function PhasesMeter({
  className,
  parts,
}: {
  className?: string;
  parts: readonly PhasePart[];
}) {
  return (
    <MeterParts as="span" className={className} data-slot="phases-meter">
      {parts.map((part) => {
        const share = part.uncovered ? 0 : Math.min(1, Math.max(0, part.share ?? 0));

        return (
          <MeterPart
            as="span"
            className="relative min-w-0 basis-6 overflow-hidden"
            dashed={part.uncovered}
            key={part.key}
            weight={part.weight}
          >
            {share > 0 && (
              <span
                className={cn(
                  "rounded-meter absolute inset-y-0 left-0 max-w-full min-w-1.5",
                  part.current ? "bg-success/30" : "bg-success",
                )}
                style={{ width: `${share * PERCENT}%` }}
              />
            )}
          </MeterPart>
        );
      })}
    </MeterParts>
  );
}
