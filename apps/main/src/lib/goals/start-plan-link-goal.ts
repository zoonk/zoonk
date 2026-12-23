import "server-only";
import { postAsLearner } from "@/lib/api/learner-api";
import { sentOnboardingMissionsSchema } from "@/lib/onboarding-missions/sent-onboarding-missions";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type PathLinkStartInput } from "@zoonk/core/plans/plan-link-contract";
import { type GoalLimit } from "@zoonk/learn/onboarding/onboarding-actions";
import { z } from "zod";
import { toGoalStartFailure } from "./goal-limit-reason";

const startSchema = z.object({
  goal: z.object({ id: z.string() }),
  onboardingMissions: sentOnboardingMissionsSchema,
});

const CREATED = 201;

export type PlanLinkStart =
  | {
      goalId: string;
      /** False for the goal the learner already has from this plan. */
      isNew: boolean;
      onboardingMissions: OnboardingMissionsView | null;
      status: "started";
    }
  | ({ status: "limitReached" } & GoalLimit)
  | { status: "failed" };

/** The goal is the learner's new one, or the one they already have from this plan. */
export async function startPlanLinkGoal({
  input,
  planId,
}: {
  input: PathLinkStartInput;
  planId: string;
}): Promise<PlanLinkStart> {
  const response = await postAsLearner({
    body: input,
    path: `/v1/plan-links/${encodeURIComponent(planId)}/goals`,
  });

  if (!response.ok) {
    return toGoalStartFailure(response.json);
  }

  const started = startSchema.safeParse(response.json).data;

  if (!started) {
    return { status: "failed" };
  }

  const { goal, onboardingMissions } = started;

  return {
    goalId: goal.id,
    isNew: response.status === CREATED,
    onboardingMissions,
    status: "started",
  };
}
