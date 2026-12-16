import {
  judgeGoalAudienceStep,
  saveGoalAudienceVerdictStep,
  startGoalAudienceBuildStep,
} from "./steps/goal-audience-steps";

export async function judgeGoalAudience(input: Parameters<typeof judgeGoalAudienceStep>[0]) {
  const verdict = await judgeGoalAudienceStep(input);

  if (verdict) {
    await saveGoalAudienceVerdictStep({ goalId: input.goalId, verdict });
  }
}

/** Judges what the learner's background already says, and never waits for them to say more. */
export async function resolveGoalAudience(input: Parameters<typeof judgeGoalAudienceStep>[0]) {
  await judgeGoalAudience(input);
  return startGoalAudienceBuildStep(input.goalId);
}
