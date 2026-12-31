import "server-only";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getUpNext } from "@zoonk/learn/session/set-stops";
import { getStudyTimeZone } from "../learner/learner-clock";

/** The open goal's next stop, the one Learn leads with; null when nothing can be studied now. */
export async function readNextStop(): Promise<GoalStop | null> {
  const goalId = await getActiveGoalId();

  if (!goalId) {
    return null;
  }

  const result = await getGoalNext({ goalId, timeZone: await getStudyTimeZone() });
  return result.status === "ready" ? getUpNext(result.next) : null;
}
