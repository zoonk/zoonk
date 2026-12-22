"use client";

import {
  type PlayScore,
  type PlayScorePart,
} from "@zoonk/core/library/instruments/play-score-contract";
import { useExtracted } from "next-intl";
import { isSounded, partSequence } from "./play-sequence";
import { type PlayMark } from "./play-work";
import { StepChip } from "./step-chip";
import { useStepName } from "./use-step-name";

const CHIP_REM = 2.75;

function PlayedStrip({ marks, part }: { marks: readonly PlayMark[]; part: PlayScorePart }) {
  const t = useExtracted();
  const nameOf = useStepName(part);
  const steps = partSequence(part);
  const shortest = Math.min(...steps.map((step) => step.beats));
  const played = steps.filter((step) => isSounded(step)).length;
  const heard = marks.filter((mark) => mark === "heard").length;
  // Play along listens to nothing, and a set opened again elsewhere no longer knows each note.
  const wasHeard = marks.some((mark) => mark !== "along" && mark !== "rest");

  return (
    <section className="flex flex-col gap-2">
      {part.title && <h3 className="text-base font-medium">{part.title}</h3>}
      {wasHeard && (
        <p className="sr-only">
          {t("{heard, number} of {played, number} heard", { heard, played })}
        </p>
      )}
      <div aria-hidden="true" className="flex flex-wrap gap-1.5" dir="ltr">
        {steps.map((step, index) =>
          step.kind === "rest" ? null : (
            <StepChip
              className="h-11 rounded-lg px-1.5 text-base"
              // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
              key={index}
              name={nameOf(step)}
              showsName
              state={marks[index] ?? "along"}
              style={{ minWidth: `${CHIP_REM * Math.min(2, step.beats / shortest)}rem` }}
            />
          ),
        )}
      </div>
    </section>
  );
}

/** The learner's own set, part by part, as it was played. */
export function PlayedStrips({
  marks,
  score,
}: {
  marks: readonly (readonly PlayMark[])[];
  score: PlayScore;
}) {
  return (
    <div className="flex flex-col gap-6" data-slot="played-strips">
      {score.parts.map((part, index) => (
        <PlayedStrip key={part.key} marks={marks[index] ?? []} part={part} />
      ))}
    </div>
  );
}
