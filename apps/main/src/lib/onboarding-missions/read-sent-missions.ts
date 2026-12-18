import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { isJsonObject } from "@zoonk/utils/json";
import { sentOnboardingMissionsSchema } from "./sent-onboarding-missions";

/** The missions in a write's answer, or none when it sent none it could read. */
export function readSentOnboardingMissions(body: unknown): OnboardingMissionsView | null {
  const missions = isJsonObject(body) ? body.onboardingMissions : null;
  return sentOnboardingMissionsSchema.safeParse(missions).data ?? null;
}
