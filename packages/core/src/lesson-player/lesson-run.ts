import { type StepKind } from "@zoonk/db";
import { sumOf } from "@zoonk/utils/number";
import { type PlayableLibraryStep } from "./playable-lesson";

const READ_ONLY_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "hook",
  "summary",
  "vocabulary",
  "workedExample",
]);

/** Every answerable step is required to finish unless an explicit completion exception applies. */
export function isAnswerableStep(step: { kind: StepKind }): boolean {
  return !READ_ONLY_KINDS.has(step.kind);
}

export function isRetryStep(step: { kind: StepKind }): boolean {
  return step.kind === "activity" || step.kind === "check";
}

export type RunAttempt = { isCorrect: boolean; score?: number | null; stepId: string | null };

type RunStep = Pick<PlayableLibraryStep, "id" | "kind"> & { asked?: number };

type StepAttempt = Omit<RunAttempt, "stepId"> & { stepId: string };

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

/** A screen that asks several questions counts each, by the share its first answer got right. */
function countRight({ attempt, asked }: { asked: number; attempt: StepAttempt }): number {
  if (attempt.isCorrect) {
    return asked;
  }

  return asked === 1 ? 0 : Math.round((attempt.score ?? 0) * asked);
}

/** Attempts must be oldest first; count each screen's first answer once. Optional screens count when answered but never block completion. */
export function tallyLessonRun({
  attempts,
  optionalStepIds = new Set(),
  completedStepIds = new Set(),
  steps,
}: {
  attempts: RunAttempt[];
  optionalStepIds?: ReadonlySet<string>;
  completedStepIds?: ReadonlySet<string>;
  steps: RunStep[];
}): LessonRunTally {
  const answerable = steps.filter((step) => isAnswerableStep(step)).map((step) => step.id);
  const answerableIds = new Set(answerable);
  const required = steps.filter((step) => !optionalStepIds.has(step.id));

  const counted = attempts
    .filter((attempt) => isStepAttempt(attempt))
    .filter((attempt) => answerableIds.has(attempt.stepId));

  const firstAnswers = new Map<string, StepAttempt>();
  const fixed = new Set<string>();

  for (const attempt of counted) {
    const { isCorrect, stepId } = attempt;

    if (!firstAnswers.has(stepId)) {
      firstAnswers.set(stepId, attempt);
    } else if (isCorrect && !firstAnswers.get(stepId)?.isCorrect) {
      fixed.add(stepId);
    }
  }

  const askedBy = new Map(steps.map(({ asked = 1, id }) => [id, asked]));

  const results = [...firstAnswers.values()].map((attempt) => {
    const asked = askedBy.get(attempt.stepId) ?? 1;
    const right = countRight({ asked, attempt });
    return { right, wrong: asked - right };
  });

  return {
    correctCount: sumOf(results.map(({ right }) => right)),
    incorrectCount: sumOf(results.map(({ wrong }) => wrong)),
    isComplete:
      answerable.every(
        (stepId) =>
          optionalStepIds.has(stepId) || completedStepIds.has(stepId) || firstAnswers.has(stepId),
      ) || passedEveryCheck({ attempts: counted, steps: required }),
    mistakesFixed: fixed.size,
  };
}
