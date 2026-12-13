import "server-only";
import { readActiveGoal } from "../learner/facts/learning-profile";
import { getSession } from "../users/get-session";

export async function getCurrentGoal() {
  "use cache: private";

  const session = await getSession();

  const goal = session ? await readActiveGoal(session.user.id) : null;

  return goal
    ? { displayName: goal.displayName, id: goal.id, kind: goal.kind, status: goal.status }
    : null;
}

export async function getActiveGoalId(): Promise<string | null> {
  const goal = await getCurrentGoal();
  return goal?.id ?? null;
}
