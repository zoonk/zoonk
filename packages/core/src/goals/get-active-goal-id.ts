import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { readActiveGoal } from "../learner/facts/learning-profile";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { getLearnerSession } from "../users/get-session";

export async function getCurrentGoal() {
  "use cache: private";

  const session = await getLearnerSession();

  const goal = session ? await readActiveGoal(session) : null;

  return goal
    ? { displayName: goal.displayName, id: goal.id, kind: goal.kind, status: goal.status }
    : null;
}

export async function getActiveGoalId(): Promise<string | null> {
  const goal = await getCurrentGoal();
  return goal?.id ?? null;
}

/** During setup the test link names a goal the learner hasn't selected yet. */
export async function getTestGoal(named?: string) {
  "use cache: private";

  const goalId = named ?? (await getActiveGoalId());

  if (!goalId) {
    return null;
  }

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready" || owned.goal.status === "archived") {
    return null;
  }

  const { details, displayName, id, kind, targetLanguage } = owned.goal;

  return {
    details: { subject: isJsonObject(details) ? details.subject : null },
    displayName,
    id,
    kind,
    targetLanguage,
  };
}
