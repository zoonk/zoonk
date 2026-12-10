import { setUpPlanInSteps } from "../../plans/_test-utils/set-up-plan";
import { listCurrentUserGoalPaths } from "../list-current-user-goals";
import { prepareCourseGoalPlan } from "../prepare-course-goal-plan";
import { startCoursePath } from "../start-course-goal";

export async function startCourseWithPlan(input: Parameters<typeof startCoursePath>[0]) {
  const result = await startCoursePath(input);

  if (result.status !== "created") {
    return result;
  }

  await prepareCourseGoalPlan({ goalId: result.goal.id });
  await setUpPlanInSteps(result.goal.id);
  const list = await listCurrentUserGoalPaths();
  const goal = list?.goals.find(({ id }) => id === result.goal.id);

  if (!goal) {
    throw new Error("The started course goal is missing.");
  }

  return { ...result, goal };
}
