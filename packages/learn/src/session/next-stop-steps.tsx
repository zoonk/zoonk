"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type LearnKind } from "../_components/kind-tile";
import { type PhaseStatus, getPhaseProgress } from "../generation/_utils/phase-progress";
import {
  type GenerationKind,
  type LessonKind,
  getGenerationKind,
} from "../generation/generation-kinds";
import { type GenerationRun, toHeldRun } from "../generation/generation-run";
import { getActiveStepLabel } from "../generation/generation-step-label";
import { PhaseStatusText } from "../generation/generation-wait";
import { useGenerationCopy } from "../generation/use-generation-copy";

const DOT_CLASS: Record<PhaseStatus, string> = {
  active: "bg-success ring-success ring-offset-background size-2 ring-2 ring-offset-2",
  completed: "bg-success size-2",
  failed: "bg-warning size-2",
  pending: "bg-surface-3 size-2",
};

/** What a stop that isn't a lesson can wait for before it starts. */
export type StopWritingKind =
  | Extract<GenerationKind, "challengeQuestions" | "mockPaper">
  | "writingPrompt";

/** A practice and a test wait for questions as a fight does, each under its own name. */
function useQuestionsCopy() {
  const t = useExtracted();

  return (stopKind: LearnKind): { name: string; ready: string } => {
    if (stopKind === "practice") {
      return { name: t("Writing your practice"), ready: t("Your practice is ready") };
    }

    return stopKind === "test"
      ? { name: t("Writing your test"), ready: t("Your test is ready") }
      : { name: t("Writing your challenge"), ready: t("Your challenge is ready") };
  };
}

function useReadyText() {
  const t = useExtracted();

  return (kind: Exclude<LessonKind | StopWritingKind, "challengeQuestions">): string => {
    switch (kind) {
      case "challenge":
        return t("Your challenge is ready");
      case "lesson":
        return t("Your lesson is ready");
      case "mockPaper":
        return t("Your mock exam is ready");
      case "writingPrompt":
        return t("Your question is ready");
      default:
        return kind satisfies never;
    }
  };
}

/**
 * The next stop being written, as one line under its title: a dot for each of the run's real steps
 * and the name of the one it's on. `held` is a lesson written while the learner stayed on the
 * wait's quiz: every dot done, and the line says so.
 */
export function WritingSteps({
  held,
  kind,
  run,
  stopKind,
}: {
  held: boolean;
  kind: LessonKind | StopWritingKind;
  run: GenerationRun;
  stopKind: LearnKind;
}) {
  const copy = useGenerationCopy(kind);
  const questionsCopy = useQuestionsCopy();
  const readyText = useReadyText();

  const { name, ready } =
    kind === "challengeQuestions"
      ? questionsCopy(stopKind)
      : { name: copy.name, ready: readyText(kind) };

  const shown = held ? toHeldRun(run) : run;
  const progress = getPhaseProgress({ definition: getGenerationKind(kind), run: shown });
  const step = getActiveStepLabel({ copy: copy.phases, progress, run: shown });

  return (
    <div className="flex min-h-6 items-center justify-center gap-4" data-slot="writing-steps">
      <ol aria-label={name} className="flex shrink-0 items-center gap-2.5 px-0.5">
        {progress.phases.map((phase) => (
          <li
            className={cn(
              "duration-base rounded-full transition-colors ease-out motion-reduce:transition-none",
              DOT_CLASS[phase.status],
            )}
            key={phase.id}
          >
            <span className="sr-only">
              {copy.phases[phase.id]?.label}
              <PhaseStatusText status={phase.status} />
            </span>
          </li>
        ))}
      </ol>

      {/* Up next's own status region says a lesson is ready, so this line isn't read twice. */}
      <p
        aria-hidden={held || undefined}
        aria-live="polite"
        className="text-muted-foreground min-w-0 text-base leading-6 lg:text-xl"
      >
        {held ? ready : (step ?? name)}
      </p>
    </div>
  );
}
