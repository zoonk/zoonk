import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerSession } from "../users/get-session";
import { type OwnedGoal } from "./_utils/owned-goal";
import { readOwnedGoal } from "./facts/owned-goal";

/** The GET ownership boundary; writers retain the uncached `findOwnedGoal` precondition. */
export async function getOwnedGoal(goalId: string): Promise<OwnedGoal> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const goal = isUuid(goalId) ? await readOwnedGoal(session, goalId) : null;

  return goal ? { goal, status: "ready", userId: session.user.id } : { status: "notFound" };
}

/** The same boundary for what only a goal being studied has. */
export async function getActiveGoal(
  goalId: string,
): Promise<OwnedGoal | { status: "goalNotActive" }> {
  const owned = await getOwnedGoal(goalId);

  return owned.status === "ready" && owned.goal.status !== "active"
    ? { status: "goalNotActive" }
    : owned;
}
