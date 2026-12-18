import "server-only";
import { settleActivityOnboardingMissions } from "../../onboarding-missions/activity-onboarding-missions";
import { loadMissionMoment } from "./mission-moment";
import { type MissionCompletionSource } from "./settle-missions";

/** Preserve activity points; mission rewards belong only to their separate persisted moment. */
export async function withActivityMissionMoment<Result extends object>({
  result,
  source,
  timeZone,
  userId,
}: {
  result: Result;
  source: MissionCompletionSource | null;
  timeZone: string;
  userId: string;
}) {
  const [missionMoment, onboardingMissions] = await Promise.all([
    source ? loadMissionMoment({ source, timeZone, userId }) : null,
    settleActivityOnboardingMissions({ userId }),
  ]);

  return { ...result, missionMoment, onboardingMissions };
}
