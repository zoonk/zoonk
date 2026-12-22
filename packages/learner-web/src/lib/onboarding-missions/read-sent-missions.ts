import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { logWarning } from "@zoonk/utils/logger";

/** The missions in a write's answer, or none when it sent none it could read. */
export async function readSentOnboardingMissions(
  body: unknown,
): Promise<OnboardingMissionsView | null> {
  const missions = isJsonObject(body) ? body.onboardingMissions : null;

  if (!missions) {
    return null;
  }

  const { data, error } = await safeAsync(() => import("./sent-onboarding-missions"));

  if (error) {
    logWarning("Could not read the missions after the upload succeeded", error);
    return null;
  }

  return data.sentOnboardingMissionsSchema.safeParse(missions).data ?? null;
}
