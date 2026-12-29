import { requestPlanLessonStep } from "./steps/preparation-decision-step";

/**
 * Which of a plan's next lessons to write ahead, in the plan's order. Each is claimed like one the
 * learner asks for, so changing or skipping through a plan never has more written than their
 * allowance covers. A guest gets the one they're about to start.
 */
export function claimPlanLessons({
  guest,
  lessonIds,
  userId,
}: {
  guest: boolean;
  lessonIds: readonly string[];
  userId: string;
}): Promise<string[]> {
  return lessonIds
    .slice(0, guest ? 1 : undefined)
    .reduce<Promise<string[]>>(async (previous, lessonId) => {
      const claimed = await previous;
      return (await requestPlanLessonStep({ lessonId, userId })) ? [...claimed, lessonId] : claimed;
    }, Promise.resolve([]));
}
