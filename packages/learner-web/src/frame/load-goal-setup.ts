import "server-only";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { cacheTag } from "next/cache";
import { readRevealedPlan } from "../lib/goals/revealed-plan";
import { readReadyLessons } from "../lib/ready-lessons/read-ready-lessons";

/** What Learn and Full plan show before the plan does. Kept with each tab's prefetch; goal and profile writes expire it. */
export async function loadGoalSetup(goalId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  cacheTag(getGoalsCacheTag(session.user.id), getLearningProfileCacheTag(session.user.id));

  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    return null;
  }

  const { onboarding } = result;

  const {
    canTailor,
    examSubjects,
    examWorth,
    firstLesson,
    goal,
    guide,
    placement,
    planReadiness,
    planRevealed,
    required,
    steps,
  } = onboarding;

  const ready = planReadiness.ready && !planRevealed;

  const [plan, readyLessons] = await Promise.all([
    ready ? readRevealedPlan(goalId) : null,
    readReadyLessons(goal.id),
  ]);

  return {
    exam: { examSubjects, examWorth },
    firstLesson,
    goal,
    guide,
    plan,
    planRevealed,
    questionsLeft: canTailor,
    readyLessons,
    required: required.length > 0,
    test: steps[0] === "placement" && placement?.mode === "resume" ? placement : null,
    userId: session.user.id,
  };
}
