import { type ContentAnalytics } from "../_shared/content-analytics";
import { holdLessonWritingStep, settleHoldStep } from "./steps/hold-steps";

/**
 * The run that owns a lesson's writing is the one place its payer is settled, however the lesson
 * was asked for: every call `write` and its children make carries the hold, and what they didn't
 * use is given back.
 */
export async function payLesson<
  Input extends { analytics?: ContentAnalytics; lessonId: string; planGoalId?: string },
  Result,
>(asked: Input, write: (input: Input) => Promise<Result>): Promise<Result> {
  const { analytics, lessonId, planGoalId } = asked;
  const holdId = await holdLessonWritingStep({ analytics, goalId: planGoalId, lessonId });

  if (!holdId) {
    return write({ ...asked, analytics: analytics && { ...analytics, holdId: undefined } });
  }

  try {
    return await write({ ...asked, analytics: { ...analytics, holdId } });
  } finally {
    await settleHoldStep(holdId);
  }
}
