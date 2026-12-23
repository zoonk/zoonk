"use client";

import { GenerationTimelineStatus } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import { type LearnKind } from "../_components/kind-tile";
import { getPhaseProgress } from "../generation/_utils/phase-progress";
import { type GenerationKind, getGenerationKind } from "../generation/generation-kinds";
import { type GenerationRun } from "../generation/generation-run";
import { useGenerationStepLabel } from "../generation/generation-step-label";
import { WaitLine, useGenerationProgress, useTimeLeft } from "../generation/generation-wait";
import { useGenerationCopy } from "../generation/use-generation-copy";

/** What a stop that isn't a lesson can wait for before it starts. */
export type StopWritingKind =
  | Extract<GenerationKind, "challengeQuestions" | "mockPaper">
  | "writingPrompt";

/** A practice and a test wait for questions as a fight does, each under its own name. */
function useQuestionsName() {
  const t = useExtracted();

  return (stopKind: LearnKind): string => {
    if (stopKind === "practice") {
      return t("Writing your practice");
    }

    return stopKind === "test" ? t("Writing your test") : t("Getting the Trickster ready");
  };
}

/** How far a stop being written got (0–100), and what its wait is called. */
export type StopWritingProgress = { label: string; value: number };

/**
 * The next stop being written, under its title: the step it's on over about how long is left. It
 * hands how far it got to `onWriting`, for the stop's mark to fill a ring with.
 */
export function WritingSteps({
  kind,
  onWriting,
  run,
  stopKind,
}: {
  kind: "lesson" | StopWritingKind;
  onWriting: (writing: StopWritingProgress | null) => void;
  run: GenerationRun;
  stopKind: LearnKind;
}) {
  const copy = useGenerationCopy(kind);
  const questionsName = useQuestionsName();
  const name = kind === "challengeQuestions" ? questionsName(stopKind) : copy.name;
  const progress = getPhaseProgress({ definition: getGenerationKind(kind), run });
  const value = useGenerationProgress({ kind, run });
  const done = progress.progress === 100;
  const time = useTimeLeft({ done, value, weights: progress.phases.map((phase) => phase.seconds) });
  const step = useGenerationStepLabel({ kind, run }) ?? name;

  useEffect(() => {
    onWriting({ label: name, value });
  }, [name, onWriting, value]);

  useEffect(() => () => onWriting(null), [onWriting]);

  return (
    <div className="flex flex-col items-center" data-slot="writing-steps">
      <WaitLine
        className="items-center text-center lg:text-base"
        done={done}
        step={step}
        time={time}
      />
      <GenerationTimelineStatus>{step}</GenerationTimelineStatus>
    </div>
  );
}
