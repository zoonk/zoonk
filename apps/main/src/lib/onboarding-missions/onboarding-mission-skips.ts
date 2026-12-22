"use server";

import {
  onboardingMissionSkipsInputSchema,
  onboardingSkipKeySchema,
} from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  restoreOnboardingMissionSkip,
  skipOnboardingMissions,
} from "@zoonk/core/onboarding-missions/skip-onboarding-missions";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** Skips missions or steps; false when it wasn't saved. */
export async function skipOnboardingMissionsAction(keys: unknown): Promise<boolean> {
  const parsed = onboardingMissionSkipsInputSchema.safeParse({ keys });

  if (!parsed.success) {
    await logRefusedInput("skipOnboardingMissions", parsed.error);
    return false;
  }

  const result = await skipOnboardingMissions(parsed.data);
  return result.status === "ready";
}

/** Brings a skipped mission or step back; false when it wasn't saved. */
export async function restoreOnboardingMissionAction(key: unknown): Promise<boolean> {
  const parsed = onboardingSkipKeySchema.safeParse(key);

  if (!parsed.success) {
    await logRefusedInput("restoreOnboardingMission", parsed.error);
    return false;
  }

  const result = await restoreOnboardingMissionSkip({ key: parsed.data });
  return result.status === "ready";
}
