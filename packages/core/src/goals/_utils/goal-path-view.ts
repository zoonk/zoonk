import "server-only";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { readOwnedGoal } from "../../learner/facts/owned-goal";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readPathItems } from "../../plans/path/path-items";
import {
  getPathPhaseStates,
  isPathLesson,
  isPathLessonFinished,
} from "../../plans/path/path-progress";
import { getSession } from "../../users/get-session";
import { type GoalPathView, type GoalView } from "../goal-contract";
import { toGoalPathView } from "./goal-view";

export async function readGoalPathView(view: GoalView): Promise<GoalPathView> {
  const projected = toGoalPathView(view);
  const session = await getSession();

  if (!session || !projected.plan) {
    return projected;
  }

  const userId = session.user.id;
  const goal = await readOwnedGoal(userId, view.id);

  if (!goal) {
    return projected;
  }

  cacheTag(getLearnerModelCacheTag(userId));

  const [items, required] = await Promise.all([
    readPathItems(userId, view.id),
    arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription: readActiveSubscription,
      userId,
    }),
  ]);

  if (!items) {
    return projected;
  }

  const phaseCount = Math.max(projected.plan.phaseCount, ...items.map((item) => item.phase + 1));
  const lessons = items.filter((item) => isPathLesson(item));

  const count = (list: typeof lessons) =>
    list.reduce((total, item) => total + (item.lessons ?? 1), 0);

  return {
    ...projected,
    plan: {
      currentPhase: getPathPhaseStates({
        items,
        phaseChallengesRequired: required,
        phases: phaseCount,
      }).current,
      lessonsDone: count(lessons.filter((item) => isPathLessonFinished(item))),
      lessonsTotal: count(lessons),
      phaseCount,
      ready: projected.plan.ready,
    },
  };
}
