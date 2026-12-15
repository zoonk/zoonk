import "server-only";
import { cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { readCurriculumRebuild } from "../learner/facts/curriculum-rebuild";
import { loadOwnedPlanContext } from "./_utils/owned-plan";
import { buildPathView } from "./path/path-view";
import { type PlanPathView } from "./plan-path-view-contract";

export type GoalPathResult =
  | { plan: PlanPathView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getGoalPath(goalId: string): Promise<GoalPathResult> {
  "use cache: private";

  const loaded = await loadOwnedPlanContext(goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal } = loaded.context;

  const [plan, rebuilding] = await Promise.all([
    buildPathView(loaded),
    goal.planRevealedAt ? false : readCurriculumRebuild(goal.userId, goalId),
  ]);

  for (const course of plan.productCourses ?? []) {
    cacheTag(getCourseCacheTag(course.courseId));
  }

  return inLearnerScript(
    { plan: { ...plan, ready: plan.ready && !rebuilding }, status: "ready" as const },
    { language: getGoalContentLanguage(goal), learnerText: ["displayName"], userId: goal.userId },
  );
}
