import { type StepKind } from "@zoonk/db";
import { type ActivityAnswer } from "../library/activities/activity-answer-schema";
import { type LessonStepAnswer } from "./contract";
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

/**
 * What the learner did on a practice played through its guide, or null for any other answer. Every
 * miss was put right on the spot, so its first answer closes it and the lesson's end doesn't ask it
 * again.
 */
export function playedTurns(
  answer: LessonStepAnswer | { kind: "hook" } | null | undefined,
): Extract<ActivityAnswer, { kind: "turns" }> | null {
  return answer?.kind === "activity" && answer.answer.kind === "turns" ? answer.answer : null;
}

/** The app did part of the practice for the learner, whatever the app that sent it says of its help. */
export function wasShownATurn(answer: LessonStepAnswer | { dontKnow: true }): boolean {
  return "kind" in answer && (playedTurns(answer)?.turns.some(({ shown }) => shown) ?? false);
}

export type RunAttempt = { inTurns?: boolean; isCorrect: boolean; stepId: string | null };

type RunStep = Pick<PlayableLibraryStep, "id" | "kind">;

type StepAttempt = RunAttempt & { stepId: string };

export type LessonRunTally = {
  correctCount: number;
  incorrectCount: number;
  /** Every answerable screen was answered, or "I know this" passed every check. */
  isComplete: boolean;
  mistakesFixed: number;
  /**
   * The count the lesson's end shows. A practice played in turns ended with every screen right, so
   * counting its misses would send the learner looking for a mistake they already fixed.
   */
  shown: { correct: number; total: number };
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

  const firstVerdicts = new Map<string, boolean>();
  const inTurns = new Set(counted.filter((attempt) => attempt.inTurns).map(({ stepId }) => stepId));
  const fixed = new Set<string>();

  for (const { isCorrect, stepId } of counted) {
    if (!firstVerdicts.has(stepId)) {
      firstVerdicts.set(stepId, isCorrect);
    } else if (isCorrect && !firstVerdicts.get(stepId)) {
      fixed.add(stepId);
    }
  }

  const verdicts = [...firstVerdicts.values()];

  const shown = [...firstVerdicts].flatMap(([stepId, isCorrect]) =>
    inTurns.has(stepId) ? [] : [isCorrect],
  );

  return {
    correctCount: verdicts.filter(Boolean).length,
    incorrectCount: verdicts.filter((isCorrect) => !isCorrect).length,
    isComplete:
      answerable.every(
        (stepId) =>
          optionalStepIds.has(stepId) || completedStepIds.has(stepId) || firstVerdicts.has(stepId),
      ) || passedEveryCheck({ attempts: counted, steps: required }),
    mistakesFixed: fixed.size,
    shown: { correct: shown.filter(Boolean).length, total: shown.length },
  };
}
