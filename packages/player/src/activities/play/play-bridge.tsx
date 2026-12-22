"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { InstrumentPosition } from "../_components/instruments/instrument-position";
import { isSounded } from "./play-sequence";
import { StepName } from "./step-name";
import { useStepName } from "./use-step-name";

/** The phone standing on the table, showing what it will ask for first, and the sound reaching it. */
export function PlayBridgePicture({ isFlipped, score }: { isFlipped: boolean; score: PlayScore }) {
  const steps = score.parts[0]?.steps ?? [];
  const nameOf = useStepName({ steps });
  const step = steps.find((item) => isSounded(item));

  return (
    <div
      aria-hidden="true"
      className="relative mx-auto mt-4 flex w-full max-w-md items-end justify-center gap-4 border-b-4 px-4"
      data-slot="play-bridge-picture"
    >
      <svg
        className="stroke-foreground/25 mb-20 h-32 w-20 shrink-0"
        fill="none"
        strokeLinecap="round"
        strokeWidth="6"
        viewBox="0 0 72 120"
      >
        <path d="M8 46a20 20 0 0 1 0 28" />
        <path d="M24 30a42 42 0 0 1 0 60" />
        <path d="M40 14a66 66 0 0 1 0 92" />
      </svg>

      <div className="border-foreground bg-background @container-size flex h-72 w-44 flex-col items-center justify-center gap-4 rounded-t-4xl rounded-b-3xl border-[6px] p-3">
        {step && (
          <>
            <StepName name={nameOf(step)} />
            <InstrumentPosition
              drawing={score.instrument.drawing}
              isFlipped={isFlipped}
              position={step.position}
            />
          </>
        )}
      </div>
    </div>
  );
}
