import "server-only";
import { type TeamsOwnAnswer, type TeamsOwnPart } from "@zoonk/db";
import {
  findScreensToFinish,
  tallyCompletion,
} from "../../../lesson-player/_utils/completion-steps";
import { isAnswerableStep } from "../../../lesson-player/lesson-run";
import { type LoadedLesson } from "./given-content";
import { isMarked, readSavedAnswer } from "./own-answers";
import { readPlace } from "./own-part";

const PERCENT = 100;

/** How somebody did in one go at a lesson. Only they see it. */
export type PartTally = {
  /** What it asks, marked or not. */
  questions: number;
  right: number;
  wrong: number;
};

type Played = {
  answers: readonly TeamsOwnAnswer[];
  /** It ended already, and this only says it again. */
  isRepeat: boolean;
  /** A law's course or a check: everything is answered, whatever was skipped, corrected or never drawn. */
  isStrict: boolean;
  loaded: LoadedLesson;
  part: TeamsOwnPart;
  skippedWritingStepIds?: string[];
};

/** Whether they got to the last screen they had to see, or came back from it to what they missed. */
function sawEverything(
  { loaded: { lesson }, part }: Played,
  optionalStepIds: ReadonlySet<string>,
): boolean {
  const place = readPlace(part);
  const last = lesson.steps.findLastIndex(({ id }) => !optionalStepIds.has(id));
  const reached = lesson.steps.findIndex(({ id }) => id === place?.stepId);
  return place?.atMap === true || place?.round === 1 || reached >= last;
}

/** Null while a screen is missing or an answer they gave never arrived, so the lesson goes back to it. */
export function tallyPart(played: Played): PartTally | null {
  const { answers, isRepeat, isStrict, loaded, part, skippedWritingStepIds } = played;
  const { screens, lesson } = loaded;
  const kept = answers.map((row) => ({ ...readSavedAnswer(row), stepId: row.stepId }));

  const toFinish = findScreensToFinish({
    runStartedAt: part.createdAt,
    screens,
    skippedWritingStepIds: isStrict ? [] : skippedWritingStepIds,
  });

  if (!toFinish) {
    return null;
  }

  const optionalStepIds = isStrict ? new Set<string>() : toFinish.optionalStepIds;

  const { tally } = tallyCompletion({
    attempts: kept
      .filter((answer) => isMarked(answer))
      .map(({ stepId, verdict }) => ({ isCorrect: verdict === "right", stepId })),
    completedStepIds: new Set(
      kept.filter((answer) => !isMarked(answer)).map(({ stepId }) => stepId),
    ),
    completionSteps: { ...toFinish, hasLanguagePlan: false, optionalStepIds },
  });

  const right = new Set(
    kept.flatMap((answer) => (answer.verdict === "right" ? answer.stepId : [])),
  );

  const answered = new Set(kept.map(({ stepId }) => stepId));
  const checks = lesson.steps.filter(({ kind }) => kind === "check");
  const isWhole = lesson.steps.every((step) => !isAnswerableStep(step) || answered.has(step.id));

  // "I already know this" ends a lesson on its checks alone.
  const knewIt = !isStrict && checks.length > 0 && checks.every(({ id }) => right.has(id));

  const isDone =
    isRepeat ||
    (tally.isComplete &&
      (!isStrict || isWhole) &&
      (knewIt || sawEverything(played, toFinish.optionalStepIds)));

  return isDone
    ? {
        questions: lesson.steps.filter((step) => isAnswerableStep(step)).length,
        right: tally.correctCount,
        wrong: tally.incorrectCount,
      }
    : null;
}

/**
 * On the first answer to each question. One that code couldn't mark isn't right, and a check that asks nothing
 * is never passed. `mark` is the least it needs, in percent.
 */
export function reachesMark({ questions, right }: PartTally, mark: number): boolean {
  return questions > 0 && right * PERCENT >= mark * questions;
}
