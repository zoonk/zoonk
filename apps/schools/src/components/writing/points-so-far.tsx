import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { LevelBars } from "./level-bars";

/** What they made of each point, one press from changing it. */
export function PointsSoFar({
  onOpen,
  points,
  rubric,
}: {
  onOpen: (index: number) => void;
  points: readonly DecidedPoint[];
  rubric: ToCheck["rubric"];
}) {
  return (
    points.length > 0 && (
      <ul className="divide-border/60 -my-2 flex flex-col divide-y">
        {points.map(({ id, level }, index) => (
          <li key={id}>
            <button
              className="focus-visible:ring-ring/50 hover:bg-muted/50 -mx-2 flex min-h-11 w-[calc(100%+(--spacing(4)))] items-center justify-between gap-4 rounded-lg px-2 text-start text-sm font-medium outline-none focus-visible:ring-[3px]"
              onClick={() => onOpen(index)}
              type="button"
            >
              <span className="min-w-0 wrap-anywhere">
                {rubric.find((row) => row.id === id)?.criterion}
              </span>
              {level !== null && <LevelBars level={level} size="step" />}
            </button>
          </li>
        ))}
      </ul>
    )
  );
}
