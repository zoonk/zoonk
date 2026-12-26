import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settleLessonWorkflow } from "./settle-lesson-workflow";
import { holdLessonWritingStep, settleHoldStep } from "./steps/hold-steps";

/** Settled by whoever asked for the lesson. `holdId` is null when that was Zoonk. */
export type LessonPayer = { holdId: string | null };

type LessonToPay = {
  analytics?: ContentAnalytics;
  lessonId: string;
  payer?: LessonPayer;
  planGoalId?: string;
};

/** What a company set aside for this lesson's writing, for `payLesson`; null when none pays. */
export async function holdLesson({
  analytics,
  lessonId,
  payer,
  planGoalId,
}: LessonToPay): Promise<string | null> {
  return payer ? payer.holdId : holdLessonWritingStep({ analytics, goalId: planGoalId, lessonId });
}

/**
 * The run that owns a lesson's writing is the one place its payer is settled, however the lesson
 * was asked for: every call `write` and its children make carries the hold, and what they didn't
 * use is given back. `write` calls `onMade` once somebody can open the lesson, which a company of Teams pays for
 * whatever happens to what comes after it, and again with the runs it started then, which are part of its price.
 */
export async function payLesson<Input extends LessonToPay, Result>({
  asked,
  holdId,
  write,
}: {
  asked: Input;
  holdId: string | null;
  write: (input: Input, onMade: (runIds?: readonly string[]) => void) => Promise<Result>;
}): Promise<Result> {
  const { analytics } = asked;

  // Another piece of work's hold, such as the map this lesson is for, never pays for a lesson.
  const own =
    holdId || analytics?.holdId
      ? { ...asked, analytics: { ...analytics, holdId: holdId ?? undefined } }
      : asked;

  const made: { runIds: readonly string[] | null } = { runIds: null };

  try {
    return await write(own, (runIds = []) => {
      made.runIds = runIds;
    });
  } finally {
    const { runIds } = made;

    if (holdId) {
      await (runIds ? start(settleLessonWorkflow, [{ holdId, runIds }]) : settleHoldStep(holdId));
    }
  }
}
