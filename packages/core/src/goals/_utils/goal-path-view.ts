import "server-only";
import { readOwnedGoal } from "../../learner/facts/owned-goal";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { readPathItems } from "../../plans/path/path-items";
import { isPathLesson } from "../../plans/path/path-stages";
import { getLearnerSession } from "../../users/get-session";
import { type GoalPathView, type GoalView } from "../goal-contract";

export async function readGoalPathView(projected: GoalView): Promise<GoalPathView> {
  const session = await getLearnerSession();

  if (!session || !projected.plan) {
    return projected;
  }

  const userId = session.user.id;
  const goal = await readOwnedGoal(session, projected.id);

  if (!goal) {
    return projected;
  }

  const items = await readPathItems(userId, projected.id);

  if (!items) {
    return projected;
  }

  const { known, studied, total } = countLessonProgress(items.filter((item) => isPathLesson(item)));

  return {
    ...projected,
    plan: {
      lessonsDone: known + studied,
      lessonsKnown: known,
      lessonsTotal: total,
      ready: projected.plan.ready,
    },
  };
}
