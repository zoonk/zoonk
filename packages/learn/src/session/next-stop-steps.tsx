"use client";

import { GenerationTimelineStatus } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { type LearnKind } from "../_components/kind-tile";
import { getPhaseProgress } from "../generation/_utils/phase-progress";
import { type GenerationKind, getGenerationKind } from "../generation/generation-kinds";
import { type GenerationRun } from "../generation/generation-run";
import { useGenerationStepLabel } from "../generation/generation-step-label";
import { WaitMeter, useGenerationProgress } from "../generation/generation-wait";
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

    return stopKind === "test" ? t("Writing your test") : t("Writing your challenge");
  };
}

/**
 * The next stop being written, under its title: its bar filling as the run goes, the step it's on
 * and about how long is left.
 */
export function WritingSteps({
  kind,
  run,
  stopKind,
}: {
  kind: "lesson" | StopWritingKind;
  run: GenerationRun;
  stopKind: LearnKind;
}) {
  const copy = useGenerationCopy(kind);
  const questionsName = useQuestionsName();
  const name = kind === "challengeQuestions" ? questionsName(stopKind) : copy.name;
  const progress = getPhaseProgress({ definition: getGenerationKind(kind), run });
  const value = useGenerationProgress({ kind, run });
  const done = progress.progress === 100;
  const step = useGenerationStepLabel({ kind, run }) ?? name;

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col lg:max-w-sm" data-slot="writing-steps">
      <WaitMeter
        className="lg:text-base"
        compact
        done={done}
        label={name}
        statuses={progress.phases.map((phase) => phase.status)}
        step={step}
        value={value}
        weights={progress.phases.map((phase) => phase.seconds)}
      />
      <GenerationTimelineStatus>{step}</GenerationTimelineStatus>
    </div>
  );
}
