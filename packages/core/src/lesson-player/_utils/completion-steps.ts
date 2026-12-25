import { type LearningEvent, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isFixedSince } from "../../content-fixes/fixed-since";
import {
  filterSkippedSteps,
  findUnfinishedActivities,
} from "../../language/activities/language-activities";
import { loadSkippedActivities } from "../../language/activities/skipped-activities";
import { type RunAttempt, isAnswerableStep, tallyLessonRun } from "../lesson-run";
import { findFixedScreens } from "./fixed-screens";
import { type findCompletionLesson } from "./lesson-rows";
import { loadCompletionScreens } from "./load-playable-steps";
import { getLatePictureStepIds } from "./screen-pictures";

/** Completion skips must commit atomically without inventing graded attempts or reviews. */
export async function recordSkippedWritingSteps({
  deferredStepIds,
  run,
  skippedWritingStepIds,
  tx,
}: {
  deferredStepIds: string[];
  run: LearningEvent;
  skippedWritingStepIds: string[];
  tx: TransactionClient;
}) {
  if (skippedWritingStepIds.length === 0 && deferredStepIds.length === 0) {
    return;
  }

  foundRow(
    await tx
      .update(tables.learningEvents)
      .set({
        contentIds: {
          ...(isJsonObject(run.contentIds) ? run.contentIds : {}),
          ...(deferredStepIds.length > 0 && { deferredStepIds }),
          ...(skippedWritingStepIds.length > 0 && { skippedWritingStepIds }),
        },
      })
      .where(eq(tables.learningEvents.id, run.id))
      .returning({ id: tables.learningEvents.id }),
  );
}

type LessonToFinish = Pick<
  NonNullable<Awaited<ReturnType<typeof findCompletionLesson>>>,
  "id" | "language" | "sentenceOrdersAttempts" | "steps" | "targetLanguage"
>;

/** `since` is when the sitting started, or an earlier day when that isn't known yet. */
export async function loadScreensToFinish({
  lesson,
  since,
}: {
  lesson: LessonToFinish;
  since: Date;
}) {
  const [steps, fixedScreens] = await Promise.all([
    loadCompletionScreens(lesson),
    findFixedScreens({ screens: lesson.steps, startedAt: since }),
  ]);

  return { fixedScreens, rows: lesson.steps, steps };
}

type ScreensToFinish = Awaited<ReturnType<typeof loadScreensToFinish>>;

/**
 * Temporary writing skips are not permanent Plan preferences and add no verdict. A screen a fix
 * changed during the run is optional, since its answer may have been excused rather than saved.
 * A dictation or a speaking screen is optional: a learner who can't listen or talk today goes on
 * without it, and the server can't tell that from a learner who chose not to. A screen the app
 * can't show is optional, so an installed build older than the content still finishes the lesson,
 * and so is an answer no model could check, which left no verdict.
 */
export function findScreensToFinish({
  runStartedAt,
  screens: { fixedScreens, rows, steps },
  skippedWritingStepIds = [],
  uncheckedStepIds = [],
  unplayableStepIds = [],
}: {
  runStartedAt: Date;
  screens: ScreensToFinish;
  skippedWritingStepIds?: string[];
  uncheckedStepIds?: string[];
  unplayableStepIds?: string[];
}) {
  const writingStepIds = new Set(
    steps.filter((step) => step.kind === "typedAnswer").map((step) => step.id),
  );

  if (skippedWritingStepIds.some((id) => !writingStepIds.has(id))) {
    return null;
  }

  const fixedStepIds = [...fixedScreens].flatMap(([id, fixedAt]) =>
    isFixedSince({ fixedAt, startedAt: runStartedAt }) ? [id] : [],
  );

  return {
    optionalStepIds: new Set([
      ...getLatePictureStepIds({ rows, runStartedAt }),
      ...fixedStepIds,
      ...skippedWritingStepIds,
      ...uncheckedStepIds,
      ...unplayableStepIds,
      ...steps
        .filter((step) => step.dictation || step.kind === "spokenAnswer")
        .map((step) => step.id),
    ]),
    steps,
  };
}

export async function loadCompletionSteps({
  lesson,
  userId,
  ...sitting
}: Omit<Parameters<typeof findScreensToFinish>[0], "screens"> & {
  lesson: LessonToFinish;
  userId: string;
}) {
  const { targetLanguage } = lesson;

  const [screens, skippedActivities] = await Promise.all([
    loadScreensToFinish({ lesson, since: sitting.runStartedAt }),
    targetLanguage ? loadSkippedActivities({ targetLanguage, userId }) : null,
  ]);

  const toFinish = findScreensToFinish({ ...sitting, screens });
  return toFinish && { ...toFinish, hasLanguagePlan: skippedActivities !== null };
}

type CompletionSteps = NonNullable<Awaited<ReturnType<typeof loadCompletionSteps>>>;

/**
 * Completion accepts any screens the learner's plan could have served, since their copy of a lesson may predate a plan
 * change (an app's cached copy, a change mid-lesson, on another device or between sittings) and the plan lets them
 * skip any kind of practice: in a language lesson of a language they have a plan for, a kind of practice they didn't
 * finish is left out, unless that leaves only the summary, which no read serves. A screen they answered still counts.
 */
function findOptionalStepIds({
  answers,
  completionSteps: { hasLanguagePlan, optionalStepIds, steps },
}: {
  answers: readonly { stepId: string | null }[];
  completionSteps: CompletionSteps;
}): ReadonlySet<string> {
  if (!hasLanguagePlan) {
    return optionalStepIds;
  }

  const unfinished = findUnfinishedActivities({
    doneStepIds: new Set([...optionalStepIds, ...answers.flatMap((answer) => answer.stepId ?? [])]),
    steps: steps.filter((step) => isAnswerableStep(step)),
  });

  const kept = new Set(
    filterSkippedSteps({ activities: unfinished, steps }).map((step) => step.id),
  );

  return new Set([
    ...optionalStepIds,
    ...steps.filter((step) => !kept.has(step.id)).map((step) => step.id),
  ]);
}

/** Whether the lesson is finished, decided one way for everyone who plays it. */
export function tallyCompletion({
  attempts,
  completedStepIds,
  completionSteps,
}: {
  attempts: RunAttempt[];
  completedStepIds: ReadonlySet<string>;
  completionSteps: CompletionSteps;
}) {
  const optionalStepIds = findOptionalStepIds({ answers: attempts, completionSteps });

  const tally = tallyLessonRun({
    attempts,
    completedStepIds,
    optionalStepIds,
    steps: completionSteps.steps,
  });

  const missingTimeline =
    !tally.isComplete &&
    completionSteps.steps.some(
      (step) =>
        step.isInteractiveTimeline &&
        !optionalStepIds.has(step.id) &&
        !attempts.some((attempt) => attempt.stepId === step.id),
    );

  return { missingTimeline, tally };
}
