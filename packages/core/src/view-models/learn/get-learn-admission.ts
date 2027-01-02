import "server-only";
import { admitGoalDay } from "../_utils/admit-goal-day";

export type LearnAdmission =
  | { goalId: string; status: "admitted" | "preparing" }
  | { status: "goalNotActive" | "noGoal" | "notFound" | "unauthorized" };

/** Which of Learn's screens the signed-in learner gets, without reading what it shows. */
export async function getLearnAdmission(): Promise<LearnAdmission> {
  "use cache: private";

  const admission = await admitGoalDay();

  if (admission.status === "admitted") {
    return { goalId: admission.owned.goal.id, status: "admitted" };
  }

  return admission.status === "preparing"
    ? { goalId: admission.goal.id, status: "preparing" }
    : { status: admission.status };
}
