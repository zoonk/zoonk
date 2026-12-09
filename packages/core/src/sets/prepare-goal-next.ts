import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { askForLessons } from "../lookahead/lessons-ask";
import { getSession } from "../users/get-session";
import { loadGoalNext } from "./_utils/load-goal-next";
import { type PrepareGoalNextInput, type PrepareGoalNextResult } from "./stop-action-contract";

/**
 * Asks for what's next in the signed-in learner's goal to be prepared, when its next lessons aren't
 * outlined. `needed` carries the ask the caller starts the goal's preparation with; a goal that
 * already has something next answers with it and asks for nothing.
 */
export async function prepareGoalNext(input: PrepareGoalNextInput): Promise<PrepareGoalNextResult> {
  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const next = await loadGoalNext({ goal, now: new Date(), timeZone: input.timeZone });

  if (!next) {
    return { status: "planNotReady" };
  }

  if (next.status !== "preparing") {
    return { next, status: "ready" };
  }

  const [lessonsAskedAt, session] = await Promise.all([
    askForLessons({ goalId: goal.id }),
    getSession(),
  ]);

  return lessonsAskedAt === null
    ? { status: "planNotReady" }
    : { guest: session?.user.isAnonymous === true, lessonsAskedAt, status: "needed", userId };
}
