"use client";

import { rhythmHitSteps } from "@zoonk/core/library/activities/templates/_utils/music";
import { cn } from "@zoonk/ui/lib/utils";
import { type HitResult } from "./rhythm-results";
import { type RunPosition } from "./use-rhythm-run";

const DOT_CLASSES: Record<HitResult["status"], string> = {
  early: "bg-warning",
  late: "bg-warning",
  missed: "border-destructive border-2 bg-transparent",
  onTime: "bg-success",
};

const SHIFT_PERCENT = 90;

/** An early tap sits before its square and a late one after it. */
function tapShift({ status }: HitResult): number {
  if (status === "early") {
    return -SHIFT_PERCENT;
  }

  return status === "late" ? SHIFT_PERCENT : 0;
}

function steps(pattern: string): { index: number; isHit: boolean }[] {
  return Array.from(pattern, (symbol, index) => ({ index, isHit: symbol === "x" }));
}

function stepSlot({ index, stepsPerBeat }: { index: number; stepsPerBeat: number }) {
  return cn("min-w-0 flex-1", index > 0 && index % stepsPerBeat === 0 && "ml-1.5");
}

function RoundRow({
  pattern,
  playingStep,
  results,
  stepsPerBeat,
}: {
  pattern: string;
  playingStep: number | null;
  results: readonly HitResult[] | null;
  stepsPerBeat: number;
}) {
  const hitIndexes = steps(pattern)
    .filter((step) => step.isHit)
    .map((step) => step.index);

  return (
    <div className="flex items-end gap-0.5">
      {steps(pattern).map((step) => {
        const result = step.isHit ? results?.[hitIndexes.indexOf(step.index)] : undefined;

        return (
          <div
            className={cn(
              "flex flex-col items-center gap-1",
              stepSlot({ index: step.index, stepsPerBeat }),
            )}
            key={step.index}
          >
            <span
              className={cn(
                "size-2.5 rounded-full",
                result ? DOT_CLASSES[result.status] : "bg-transparent",
              )}
              style={result ? { translate: `${String(tapShift(result))}% 0` } : undefined}
            />
            <span
              className={cn(
                "aspect-square max-h-8 w-full rounded-xs motion-safe:transition-[scale]",
                step.isHit ? "bg-viz-accent" : "bg-foreground/10",
                playingStep === step.index && "ring-foreground scale-115 ring-2",
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

export function RhythmGrid({
  pattern,
  position,
  results,
  rounds,
  stepsPerBeat,
}: {
  pattern: string;
  position: RunPosition | null;
  results: readonly HitResult[] | null;
  rounds: number;
  stepsPerBeat: number;
}) {
  const hitsPerRound = rhythmHitSteps(pattern).length;

  return (
    <div aria-hidden="true" className="flex flex-col gap-2" data-slot="rhythm-grid">
      {Array.from({ length: rounds }, (_, round) => (
        <RoundRow
          key={round}
          pattern={pattern}
          playingStep={position?.round === round ? position.step : null}
          results={results?.slice(round * hitsPerRound, (round + 1) * hitsPerRound) ?? null}
          stepsPerBeat={stepsPerBeat}
        />
      ))}

      <div className="flex gap-0.5">
        {steps(pattern).map((step) => (
          <span
            className={cn(
              "text-muted-foreground text-center text-xs tabular-nums",
              stepSlot({ index: step.index, stepsPerBeat }),
            )}
            key={step.index}
          >
            {step.index % stepsPerBeat === 0 ? step.index / stepsPerBeat + 1 : null}
          </span>
        ))}
      </div>
    </div>
  );
}
