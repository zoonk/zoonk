import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import {
  judgeGoalAudienceStep,
  readGoalAudienceWaitStep,
  saveGoalAudienceVerdictStep,
  startGoalAudienceBuildStep,
} from "./steps/goal-audience-steps";

export async function judgeGoalAudience(input: Parameters<typeof judgeGoalAudienceStep>[0]) {
  const verdict = await judgeGoalAudienceStep(input);

  if (verdict) {
    await saveGoalAudienceVerdictStep({ goalId: input.goalId, verdict });
  }
}

export async function resolveGoalAudience(input: Parameters<typeof judgeGoalAudienceStep>[0]) {
  const wait = await repeatUntil({
    done: (status) => status !== "waiting",
    run: () => readGoalAudienceWaitStep(input.goalId),
    times: 61,
    wait: () => sleep("3s"),
  });

  if (wait === "ready") {
    await judgeGoalAudience(input);
  }

  return startGoalAudienceBuildStep({
    goalId: input.goalId,
    timedOut: wait === "timedOut" || wait === "waiting",
  });
}
