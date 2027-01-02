import "server-only";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getLeadStop } from "@zoonk/core/view-models/learn/get-lead-stop";
import { getStudyTimeZone } from "../learner/learner-clock";

/** The stop Learn leads with in the open goal; null when it leads with something else. */
export async function readNextStop(): Promise<GoalStop | null> {
  return getLeadStop({ timeZone: await getStudyTimeZone() });
}
