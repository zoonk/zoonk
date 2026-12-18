import "server-only";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getSession } from "../users/get-session";
import { loadEarnedSteps } from "./_utils/step-facts";
import {
  ONBOARDING_MISSION_KEYS,
  type OnboardingMissionKey,
  type OnboardingSkipKey,
  isOnboardingMissionKey,
  listMissionSteps,
} from "./catalog";
import { readOnboardingMissions } from "./get-onboarding-missions";
import { type OnboardingMissionsView } from "./onboarding-missions-contract";
import { lockOnboardingMissions, saveOnboardingMissions } from "./settle-onboarding-missions";

export type OnboardingSkipResult =
  | { onboardingMissions: OnboardingMissionsView | null; status: "ready" }
  | { status: "ended" | "unauthorized" };

/**
 * Skips or restores keys under the learner's lock, crediting what the facts show first, so a
 * skip racing a completion never hides it. Ends the missions once every one is done or skipped.
 */
async function changeSkips(
  change: (skipped: readonly string[]) => string[],
): Promise<OnboardingSkipResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const ended = await writeLearnerChange({ userId }, async (tx) => {
    const before = await lockOnboardingMissions(tx, userId);

    if (!before || before.resolvedAt) {
      return unchanged(true);
    }

    const earned = await loadEarnedSteps(tx, userId);

    await saveOnboardingMissions(tx, {
      before,
      record: { done: [...new Set([...before.done, ...earned])], skipped: change(before.skipped) },
      userId,
    });

    return false;
  });

  if (ended) {
    return { status: "ended" };
  }

  revalidateCacheTags([getGoalsCacheTag(userId)]);

  return { onboardingMissions: await readOnboardingMissions(userId), status: "ready" };
}

/** Skips missions or steps; sending a skipped or done key again changes nothing. */
export function skipOnboardingMissions({
  keys,
}: {
  keys: readonly OnboardingSkipKey[];
}): Promise<OnboardingSkipResult> {
  return changeSkips((skipped) => [...new Set([...skipped, ...keys])]);
}

function findStepMission(step: string): OnboardingMissionKey | undefined {
  return ONBOARDING_MISSION_KEYS.find((mission) => listMissionSteps(mission).includes(step));
}

/**
 * A mission brought back brings its steps back. A step brought back from a skipped mission leaves
 * that mission's other steps skipped.
 */
function withoutSkip(skipped: readonly string[], key: OnboardingSkipKey): string[] {
  if (isOnboardingMissionKey(key)) {
    const steps = listMissionSteps(key);
    return skipped.filter((item) => item !== key && !steps.includes(item));
  }

  const mission = findStepMission(key);

  if (!mission || !skipped.includes(mission)) {
    return skipped.filter((item) => item !== key);
  }

  const others = listMissionSteps(mission).filter((step) => step !== key);
  return [...new Set([...skipped.filter((item) => item !== mission), ...others])];
}

/** Brings a skipped mission or step back while the missions last. */
export function restoreOnboardingMissionSkip({
  key,
}: {
  key: OnboardingSkipKey;
}): Promise<OnboardingSkipResult> {
  return changeSkips((skipped) => withoutSkip(skipped, key));
}
