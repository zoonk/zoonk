"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { sumOf } from "@zoonk/utils/number";
import { useExtracted } from "next-intl";
import { type PhaseStatus, getPhaseProgress } from "../generation/_utils/phase-progress";
import {
  type GenerationKind,
  type LessonKind,
  getGenerationKind,
} from "../generation/generation-kinds";
import { type GenerationRun, toHeldRun } from "../generation/generation-run";
import { getActiveStepLabel } from "../generation/generation-step-label";
import { PhaseStatusText, useGenerationProgress } from "../generation/generation-wait";
import { useGenerationCopy } from "../generation/use-generation-copy";
import { useMockTimeLeft } from "../mock/mock-preparing";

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

function useReadyText() {
  const t = useExtracted();

  return (kind: LessonKind | StopWritingKind): string => {
    switch (kind) {
      case "challenge":
      case "challengeQuestions":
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

function MockEstimate({
  run,
  seconds,
  step,
}: {
  run: GenerationRun;
  seconds: number;
  step: string;
}) {
  const kind = "mockPaper";
  const value = useGenerationProgress({ kind, run });
  const left = useMockTimeLeft({ seconds, value });
  return [step, left].join(FACT_SEPARATOR);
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
}: {
  held: boolean;
  kind: LessonKind | StopWritingKind;
  run: GenerationRun;
}) {
  const copy = useGenerationCopy(kind);
  const shown = held ? toHeldRun(run) : run;
  const progress = getPhaseProgress({ definition: getGenerationKind(kind), run: shown });
  const step = getActiveStepLabel({ copy: copy.phases, progress, run: shown });
  const ready = useReadyText()(kind);
  const label = step ?? copy.name;

  const status =
    kind === "mockPaper" && progress.progress < 100 ? (
      <MockEstimate
        run={run}
        seconds={sumOf(progress.phases.map((phase) => phase.seconds))}
        step={label}
      />
    ) : (
      label
    );

  return (
    <div className="flex min-h-6 items-center gap-4" data-slot="writing-steps">
      <ol aria-label={copy.name} className="flex shrink-0 items-center gap-2.5 px-0.5">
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
        {held ? ready : status}
      </p>
    </div>
  );
}
