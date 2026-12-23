"use server";

import { pathGoalUpdateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { updatePathGoal } from "@zoonk/core/goals/update-path-goal";
import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { changeOwnLevel } from "@zoonk/core/plans/change-own-level";
import { ownLevelChangeInputSchema } from "@zoonk/core/plans/own-level-contract";
import { unlessPlanConflict } from "@zoonk/core/plans/plan-conflict";
import { type GoalStatusOutcome } from "@zoonk/learn/journey/journey-screen";
import { type PlanMissions } from "@zoonk/learn/plan/plan-context";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { readLearnerSummary } from "../lib/learner/read-learner-summary";
import { logRefusedInput } from "../lib/refused-input";
import { retryGenerationAction } from "../onboarding/onboarding-actions";

export async function setGoalStatusAction(
  goalId: Unchecked<string>,
  status: unknown,
): Promise<GoalStatusOutcome> {
  const input = pathGoalUpdateInputSchema.safeParse({ status });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("setGoalStatusAction", input.error);
    return "failed";
  }

  const result = await unlessPlanConflict(() => updatePathGoal({ goalId, input: input.data }));

  if (result?.status === "limitReached") {
    return "limitReached";
  }

  return result?.status === "updated" ? "saved" : "failed";
}

async function saveGoalUpdate(goalId: Unchecked<string>, update: unknown): Promise<boolean> {
  const input = pathGoalUpdateInputSchema.safeParse(update);

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("saveGoalUpdate", input.error);
    return false;
  }

  const result = await unlessPlanConflict(() => updatePathGoal({ goalId, input: input.data }));
  return result?.status === "updated";
}

export async function setGoalCountryAction(
  goalId: Unchecked<string>,
  targetRegion: unknown,
): Promise<boolean> {
  return saveGoalUpdate(goalId, { targetRegion });
}

export async function applyGoalCountryAction(
  goalId: Unchecked<string>,
  targetRegion: unknown,
): Promise<LearnerSummary | null> {
  return (await saveGoalUpdate(goalId, { targetRegion })) ? readLearnerSummary() : null;
}

/** Null goes back to the goal language's own country. */
export async function setGoalContentCountryAction(
  goalId: Unchecked<string>,
  contentCountry: unknown,
): Promise<boolean> {
  return saveGoalUpdate(goalId, { contentCountry });
}

export async function applyGoalContentCountryAction(
  goalId: Unchecked<string>,
  contentCountry: unknown,
): Promise<LearnerSummary | null> {
  return (await saveGoalUpdate(goalId, { contentCountry })) ? readLearnerSummary() : null;
}

/** Null when it didn't save. */
export async function setGoalAudienceAction(
  goalId: Unchecked<string>,
  audience: unknown,
): Promise<PlanMissions | null> {
  const input = ownLevelChangeInputSchema.safeParse({ audience });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("setGoalAudienceAction", input.error);
    return null;
  }

  const result = await unlessPlanConflict(() => changeOwnLevel({ goalId, input: input.data }));
  return result?.status === "ready" ? { onboardingMissions: result.onboardingMissions } : null;
}

/** Starts a failed rebuild again; the old plan stays until the new one saves. */
export async function retryGoalRebuildAction(goalId: Unchecked<string>): Promise<boolean> {
  return (await retryGenerationAction(goalId)) !== null;
}

export async function renameGoalAction(
  goalId: Unchecked<string>,
  displayName: unknown,
): Promise<boolean> {
  const input = pathGoalUpdateInputSchema.safeParse({ displayName });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("renameGoalAction", input.error);
    return false;
  }

  const result = await unlessPlanConflict(() => updatePathGoal({ goalId, input: input.data }));
  return result?.status === "updated";
}
