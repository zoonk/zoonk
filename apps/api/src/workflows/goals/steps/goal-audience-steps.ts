import {
  judgeGoalAudience,
  offerSavedGoalAudience,
  saveGoalAudienceVerdict,
} from "@zoonk/core/goals/goal-audience-judgment";
import { readGoalAudienceWait, startGoalAudienceBuild } from "@zoonk/core/goals/goal-audience-wait";
import { getStepMetadata } from "workflow";

export async function readGoalAudienceWaitStep(goalId: string) {
  "use step";

  return readGoalAudienceWait(goalId);
}

export async function judgeGoalAudienceStep(
  input: Omit<Parameters<typeof judgeGoalAudience>[0], "runId">,
) {
  "use step";

  return judgeGoalAudience({ ...input, runId: getStepMetadata().stepId });
}

export async function saveGoalAudienceVerdictStep(
  input: Parameters<typeof saveGoalAudienceVerdict>[0],
) {
  "use step";

  await saveGoalAudienceVerdict(input);
}

export async function offerSavedGoalAudienceStep(goalId: string) {
  "use step";

  await offerSavedGoalAudience(goalId);
}

export async function startGoalAudienceBuildStep(
  input: Parameters<typeof startGoalAudienceBuild>[0],
) {
  "use step";

  return startGoalAudienceBuild(input);
}
