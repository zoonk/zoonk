import "server-only";
import { cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";
import { readGoalOpening } from "../goals/read-goal-opening";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { readCurriculumRebuild } from "../learner/facts/curriculum-rebuild";
import { isFirstLessonComing } from "./_utils/first-lesson-coming";
import { loadOwnedPlanContext } from "./_utils/owned-plan";
import { buildPathView } from "./path/path-view";
import { type PlanPathView } from "./plan-path-view-contract";

export type GoalPathResult =
  | { plan: PlanPathView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** For a capability that reads the plan once, inside its own private cache. */
export async function loadGoalPath(goalId: string): Promise<GoalPathResult> {
  const loaded = await loadOwnedPlanContext(goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal } = loaded.context;

  const [plan, rebuilding, opensLater] = await Promise.all([
    buildPathView(loaded),
    goal.planRevealedAt ? false : readCurriculumRebuild(goal.userId, goalId),
    goal.planRevealedAt
      ? false
      : readGoalOpening(goal).then(({ firstLesson }) => isFirstLessonComing({ firstLesson, goal })),
  ]);

  for (const course of plan.productCourses ?? []) {
    cacheTag(getCourseCacheTag(course.courseId));
  }

  return inLearnerScript(
    {
      plan: { ...plan, ready: plan.ready && !rebuilding && !opensLater },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), learnerText: ["displayName"], userId: goal.userId },
  );
}

export async function getGoalPath(goalId: string): Promise<GoalPathResult> {
  "use cache: private";

  return loadGoalPath(goalId);
}
