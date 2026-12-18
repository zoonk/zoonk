import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { getCurrentMission } from "../../missions/onboarding-mission-links";
import { type StoryBeat } from "./story-beats";

/** One screen per mission a write finished, naming the one Today's row goes on to, never on a read. */
export function getOnboardingMissionBeats(
  onboardingMissions: OnboardingMissionsView | null | undefined,
): StoryBeat[] {
  if (!onboardingMissions) {
    return [];
  }

  const { finished, missions } = onboardingMissions;
  const following = getCurrentMission(onboardingMissions);

  return finished.flatMap((key) => {
    const mission = missions.find((item) => item.key === key);

    return mission
      ? [
          {
            id: `onboardingMission:${key}`,
            kind: "onboardingMission" as const,
            mission: key,
            next: following ? { mission: following.key, steps: following.total } : null,
            steps: mission.total,
          },
        ]
      : [];
  });
}
