import { type ContentAnalytics } from "../_shared/content-analytics";
import { holdLessonWritingStep, settleHoldStep } from "./steps/hold-steps";

type LessonToPay = {
  analytics?: ContentAnalytics;
  lessonId: string;
  planGoalId?: string;
  upkeepHoldId?: string;
};

/** What a company set aside for this lesson's writing, for `payLesson`; null when none pays. */
export async function holdLesson({
  analytics,
  lessonId,
  planGoalId,
  upkeepHoldId,
}: LessonToPay): Promise<string | null> {
  return upkeepHoldId ?? holdLessonWritingStep({ analytics, goalId: planGoalId, lessonId });
}

/**
 * The run that owns a lesson's writing is the one place its payer is settled, however the lesson
 * was asked for: every call `write` and its children make carries the hold, and what they didn't
 * use is given back.
 */
export async function payLesson<Input extends LessonToPay, Result>({
  asked,
  holdId,
  write,
}: {
  asked: Input;
  holdId: string | null;
  write: (input: Input) => Promise<Result>;
}): Promise<Result> {
  const { analytics } = asked;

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
