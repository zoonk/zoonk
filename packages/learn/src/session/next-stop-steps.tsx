"use client";

import { GenerationTimelineStatus } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import { type LearnKind } from "../_components/kind-tile";
import { type StopWritingProgress } from "../_components/stop-tile";
import { getPhaseProgress } from "../generation/_utils/phase-progress";
import { type GenerationKind, getGenerationKind } from "../generation/generation-kinds";
import { type GenerationRun } from "../generation/generation-run";
import { useGenerationStepLabel } from "../generation/generation-step-label";
import { WaitStep, useGenerationProgress, useTimeLeft } from "../generation/generation-wait";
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

/**
 * The next stop being written, under its title: the step it's on. It hands how far it got and how
 * long is left to `onWriting`, for the stop's mark to show as a ring around the time.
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

  const duration = time?.duration;
  const words = time?.words;

  useEffect(() => {
    onWriting({ label: name, time: duration && words ? { duration, words } : null, value });
  }, [duration, name, onWriting, value, words]);

  useEffect(() => () => onWriting(null), [onWriting]);

  return (
    <div className="flex flex-col items-center" data-slot="writing-steps">
      <WaitStep className="text-center text-sm lg:text-base" done={done}>
        {step}
      </WaitStep>
      <GenerationTimelineStatus>{step}</GenerationTimelineStatus>
    </div>
  );
}
