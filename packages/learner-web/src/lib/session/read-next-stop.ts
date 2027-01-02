import "server-only";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getLeadStop } from "@zoonk/core/view-models/learn/get-lead-stop";
import { getStudyTimeZone } from "../learner/learner-clock";

export async function readNextStop(): Promise<GoalStop | null> {
  return getLeadStop({ timeZone: await getStudyTimeZone() });
}
