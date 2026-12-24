import "server-only";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { loadPreparationInputs } from "../../preparation/_utils/load-preparation-inputs";
import { readGoalPlan } from "../_utils/read-goal-plan";
import { readAdmittedGoal } from "./owned-goal";
import { readPlus } from "./plus";
import { getRequestInstant } from "./request-instant";
import { readSavedPlan } from "./saved-plan";

/** GET-only fact after ownership authorization; writes call `loadPreparationInputs` for fresh reads. */
export async function readPreparationInputs(userId: string, goalId: string) {
  "use cache: private";

  cacheTag(getLearnerModelCacheTag(userId), getUserSubscriptionCacheTag(userId));

  const [goal, savedPlan, plus, now] = await Promise.all([
    readAdmittedGoal(userId, goalId),
    readSavedPlan(userId, goalId),
    readPlus(userId, goalId),
    getRequestInstant(),
  ]);

  return loadPreparationInputs({
    blueprint: goal?.examBlueprintId
      ? await readLearnerExamBlueprint({
          blueprintId: goal.examBlueprintId,
          language: goal.language,
        })
      : null,
    goal: goal ?? undefined,
    goalId,
    hasPlus: plus !== null,
    now,
    readPlan: readGoalPlan,
    savedPlan,
    userId,
  });
}
