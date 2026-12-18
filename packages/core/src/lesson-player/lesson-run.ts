import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type PlayableLibraryStep } from "./playable-lesson";

const READ_ONLY_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "hook",
  "summary",
  "vocabulary",
  "workedExample",
]);

/** A twist is a situation's graded check; a case's run is scored. */
function isScoredScreen(content: unknown): boolean {
  if (typeof content !== "object" || content === null || !("screen" in content)) {
    return false;
  }

  const { screen } = content;

  return (
    typeof screen === "object" &&
    screen !== null &&
    "kind" in screen &&
    (screen.kind === "twist" || screen.kind === "case")
  );
}

/** A stored row's kind and content, or a playable step (a language step has no content). */
type KindAndContent = PlayableLibraryStep | { content: unknown; kind: StepKind };

function contentOf(step: KindAndContent): unknown {
  return "content" in step ? step.content : null;
}

/**
 * An acting step inside a lesson's situation (`situation` on its content): the learner's run never
 * counts, so it records no verdict, retry or skill attempt anywhere.
 */
export function isSituationStep(step: KindAndContent): boolean {
  const content = contentOf(step);
  return step.kind !== "simulation" && isJsonObject(content) && isJsonObject(content.situation);
}

/**
 * Every answerable step is required to finish unless an explicit completion exception applies. A
 * situation's decisions, way back and rule never count, so only its twist screen is answerable; a
 * chapter case's screen is answered with the learner's path.
 */
export function isAnswerableStep(step: KindAndContent): boolean {
  if (step.kind === "simulation") {
    return isScoredScreen(contentOf(step));
  }

  return !READ_ONLY_KINDS.has(step.kind) && !isSituationStep(step);
}

export function isRetryStep(step: KindAndContent): boolean {
  return (step.kind === "activity" || step.kind === "check") && !isSituationStep(step);
}

export type RunAttempt = { isCorrect: boolean; stepId: string | null };

type RunStep = Pick<PlayableLibraryStep, "id"> & KindAndContent;

type StepAttempt = { isCorrect: boolean; stepId: string };

export type LessonRunTally = {
  correctCount: number;
  incorrectCount: number;
  /** Every answerable screen was answered, or "I know this" passed every check. */
  isComplete: boolean;
  mistakesFixed: number;
};

function isStepAttempt(attempt: RunAttempt): attempt is StepAttempt {
  return attempt.stepId !== null;
}

/** Passing every check permits I know this to skip the other screens. */
function passedEveryCheck({
  attempts,
  steps,
}: {
  attempts: StepAttempt[];
  steps: RunStep[];
}): boolean {
  const rightStepIds = new Set(
    attempts.filter((attempt) => attempt.isCorrect).map((attempt) => attempt.stepId),
  );

  const checks = steps.filter((step) => step.kind === "check");

  return checks.length > 0 && checks.every((step) => rightStepIds.has(step.id));
}

/** Attempts must be oldest first; count each screen's first answer once. Optional screens count when answered but never block completion. */
export function tallyLessonRun({
  attempts,
  optionalStepIds = new Set(),
  steps,
}: {
  attempts: RunAttempt[];
  optionalStepIds?: ReadonlySet<string>;
  steps: RunStep[];
}): LessonRunTally {
  const answerable = steps.filter((step) => isAnswerableStep(step)).map((step) => step.id);
  const answerableIds = new Set(answerable);
  const required = steps.filter((step) => !optionalStepIds.has(step.id));

  const counted = attempts
    .filter((attempt) => isStepAttempt(attempt))
    .filter((attempt) => answerableIds.has(attempt.stepId));

  const firstVerdicts = new Map<string, boolean>();
  const fixed = new Set<string>();

  for (const { isCorrect, stepId } of counted) {
    if (!firstVerdicts.has(stepId)) {
      firstVerdicts.set(stepId, isCorrect);
    } else if (isCorrect && !firstVerdicts.get(stepId)) {
      fixed.add(stepId);
    }
  }

  const verdicts = [...firstVerdicts.values()];

  return {
    correctCount: verdicts.filter(Boolean).length,
    incorrectCount: verdicts.filter((isCorrect) => !isCorrect).length,
    isComplete:
      answerable.every((stepId) => optionalStepIds.has(stepId) || firstVerdicts.has(stepId)) ||
      passedEveryCheck({ attempts: counted, steps: required }),
    mistakesFixed: fixed.size,
  };
}
