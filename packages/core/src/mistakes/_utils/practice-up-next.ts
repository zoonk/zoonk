import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { type GoalNext } from "../../stops/goal-next-contract";

/**
 * What comes next once a notebook run has ended, for its Up next: in the goal the run was about,
 * or the goal the learner has open when it covered all of them. A run that was a day's block
 * already knows it. Nothing while the run is still going, and for a learner with no active goal.
 */
export async function loadPracticeUpNext({
  ended = false,
  goal,
  known,
  timeZone,
  userId,
}: {
  ended?: boolean;
  goal: Goal | null;
  known?: GoalNext;
  timeZone: string;
  userId: string;
}): Promise<{ goalNext?: GoalNext }> {
  if (known || !ended) {
    return known ? { goalNext: known } : {};
  }

  const activeId = goal ? null : await findActiveGoalId(userId);

  const open =
    goal ??
    (activeId ? await prisma.orm.public.Goal.where({ id: activeId, userId }).first() : null);

  const goalNext =
    open?.status === "active"
      ? await loadGoalNext({ goal: open, now: new Date(), timeZone })
      : null;

  return goalNext ? { goalNext } : {};
}
