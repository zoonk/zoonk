import { type ContentAnalytics } from "../_shared/content-analytics";
import { holdLessonWritingStep, settleHoldStep } from "./steps/hold-steps";

/**
 * The run that owns a lesson's writing is the one place its payer is settled, however the lesson
 * was asked for: every call `write` and its children make carries the hold, and what they didn't
 * use is given back.
 */
export async function payLesson<
  Input extends {
    analytics?: ContentAnalytics;
    holdId?: string;
    lessonId: string;
    planGoalId?: string;
  },
  Result,
>(asked: Input, write: (input: Input) => Promise<Result>): Promise<Result> {
  const { analytics, lessonId, planGoalId } = asked;

  if (asked.holdId) {
    return write({ ...asked, analytics: { ...analytics, holdId: asked.holdId } });
  }

  const holdId = await holdLessonWritingStep({ analytics, goalId: planGoalId, lessonId });

  if (!holdId) {
    // Another piece of work's hold, such as the map this lesson is for, never pays for a lesson.
    return write(
      analytics?.holdId ? { ...asked, analytics: { ...analytics, holdId: undefined } } : asked,
    );
  }

  try {
    return await write({ ...asked, analytics: { ...analytics, holdId } });
  } finally {
    await settleHoldStep(holdId);
  }
}
