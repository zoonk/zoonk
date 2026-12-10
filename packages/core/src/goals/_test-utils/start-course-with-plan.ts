import { setUpPlanInSteps } from "../../plans/_test-utils/set-up-plan";
import { getPathGoal } from "../get-goal";
import { prepareCourseGoalPlan } from "../prepare-course-goal-plan";
import { startCoursePath } from "../start-course-goal";

export async function startCourseWithPlan(input: Parameters<typeof startCoursePath>[0]) {
  const result = await startCoursePath(input);

  if (result.status !== "created") {
    return result;
  }

  await prepareCourseGoalPlan({ goalId: result.goal.id });
  await setUpPlanInSteps(result.goal.id);
  const prepared = await getPathGoal(result.goal.id);

  if (prepared.status !== "ready") {
    throw new Error("The started course goal is missing.");
  }

  return { ...result, goal: prepared.goal };
}
