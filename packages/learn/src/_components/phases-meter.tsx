import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";

const PERCENT = 100;

export type PhasePart = {
  key: number | string;
  /** How much of the phase is done, 0 to 1. */
  share?: number;
  /** The phase's size beside the others: its lessons. */
  weight: number;
};

/** A plan's phases as the meter's parts, each as wide as its share of the plan's lessons. */
export function getPhaseParts(
  phases: readonly Pick<
    PlanPathFields["phases"][number],
    "index" | "lessonShare" | "lessonsDone" | "lessonsTotal"
  >[],
): PhasePart[] {
  return phases.map((phase) => ({
    key: phase.index,
    share: phase.lessonsTotal > 0 ? phase.lessonsDone / phase.lessonsTotal : 0,
    weight: phase.lessonShare * PERCENT,
  }));
}

/** A plan's phases as one meter: a part per phase, as wide as its lessons, filled as far as it's done. */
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
        const share = Math.min(1, Math.max(0, part.share ?? 0));

        return (
          <MeterPart
            as="span"
            className="relative min-w-0 basis-6 overflow-hidden"
            key={part.key}
            weight={part.weight}
          >
            {share > 0 && (
              <span
                className="bg-success rounded-meter absolute inset-y-0 left-0 max-w-full min-w-1.5"
                style={{ width: `${share * PERCENT}%` }}
              />
            )}
          </MeterPart>
        );
      })}
    </MeterParts>
  );
}
