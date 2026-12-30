import "server-only";
import { readGoalNext, readStudyZone } from "../learner/facts/goal-next";
import { getActiveGoal } from "../learner/get-owned-goal";
import { type GoalNextResult } from "./goal-next-contract";

/** What comes next in the signed-in learner's goal. It makes no write. */
export async function getGoalNext({
  goalId,
  timeZone,
}: {
  goalId: string;
  timeZone?: string;
}): Promise<GoalNextResult> {
  "use cache: private";

  const active = await getActiveGoal(goalId);

  if (active.status !== "ready") {
    return active;
  }

  const { userId } = active;
  const next = await readGoalNext(userId, goalId, await readStudyZone(userId, goalId, timeZone));

  return next ? { next, status: "ready" } : { status: "planNotReady" };
}
