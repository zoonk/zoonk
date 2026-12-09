import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { type GoalNext } from "../../sets/set-contract";

/**
 * What comes next once a notebook run has ended, for its Up next: in the goal the run was about,
 * or the goal the learner has open when it covered all of them. Null while the run is still going,
 * and for a learner with no active goal.
 */
export async function loadPracticeUpNext({
  ended,
  goal,
  timeZone,
  userId,
}: {
  ended: boolean;
  goal: Goal | null;
  timeZone: string;
  userId: string;
}): Promise<GoalNext | null> {
  if (!ended) {
    return null;
  }

  const activeId = goal ? null : await findActiveGoalId(userId);

  const next =
    goal ?? (activeId ? await prisma.goal.findFirst({ where: { id: activeId, userId } }) : null);

  return next?.status === "active" ? loadGoalNext({ goal: next, now: new Date(), timeZone }) : null;
}
