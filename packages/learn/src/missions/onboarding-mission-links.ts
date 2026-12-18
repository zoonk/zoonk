import { type OnboardingSkipKey } from "@zoonk/core/onboarding-missions/catalog";
import {
  type OnboardingMissionsView,
  type StepOpens,
} from "@zoonk/core/onboarding-missions/onboarding-missions-contract";

export type OnboardingMission = OnboardingMissionsView["missions"][number];
export type OnboardingMissionStep = OnboardingMission["steps"][number];

/** Where an onboarding mission's step opens, and its skips. */
export type OnboardingMissionLinks = {
  hrefOf: (opens: StepOpens) => string;
  openStop: (stop: { goalId: string; stopKey: string }) => Promise<boolean>;
  /** Brings a skipped mission or step back; false when it wasn't saved. */
  restore: (key: OnboardingSkipKey) => Promise<boolean>;
  /** False when it wasn't saved. */
  skip: (keys: OnboardingSkipKey[]) => Promise<boolean>;
};

/** The mission the learner is on: the one the next step belongs to, else the first still open. */
export function getCurrentMission(missions: OnboardingMissionsView): OnboardingMission | null {
  const next = missions.next?.mission;

  return (
    missions.missions.find((mission) => mission.key === next) ??
    missions.missions.find((mission) => mission.state === "open") ??
    null
  );
}
