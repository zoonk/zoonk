import {
  judgeGoalAudience,
  saveGoalAudienceVerdict,
} from "@zoonk/core/goals/goal-audience-judgment";
import { readGoalAudienceWait, startGoalAudienceBuild } from "@zoonk/core/goals/goal-audience-wait";

export async function readGoalAudienceWaitStep(goalId: string) {
  "use step";

  return readGoalAudienceWait(goalId);
}

export async function judgeGoalAudienceStep(input: Parameters<typeof judgeGoalAudience>[0]) {
  "use step";

  return judgeGoalAudience(input);
}

export async function saveGoalAudienceVerdictStep(
  input: Parameters<typeof saveGoalAudienceVerdict>[0],
) {
  "use step";

  return saveGoalAudienceVerdict(input);
}

export async function startGoalAudienceBuildStep(
  input: Parameters<typeof startGoalAudienceBuild>[0],
) {
  "use step";

  return startGoalAudienceBuild(input);
}
