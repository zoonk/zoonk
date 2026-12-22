import "server-only";
import { getLearnerSummary } from "@zoonk/core/learner/summary/get-learner-summary";
import { getStudyTimeZone } from "./learner-clock";

export async function readLearnerSummary() {
  return getLearnerSummary(await getStudyTimeZone());
}
