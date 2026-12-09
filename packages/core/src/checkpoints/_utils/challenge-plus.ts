import "server-only";
import { type OwnedChallenge, findChallengeBlock, isChallengeCall } from "./owned-challenge";
import { arePhaseChallengesRequired, isPhaseChallengeLocked } from "./phase-challenge-access";

export async function needsPlus(challenge: OwnedChallenge): Promise<boolean> {
  const { goal, userId } = challenge;

  if (!isChallengeCall(challenge)) {
    return false;
  }

  const block = await findChallengeBlock({ challenge });

  return block?.status === "active"
    ? isPhaseChallengeLocked({ block, goalKind: goal.kind, userId })
    : !(await arePhaseChallengesRequired({ goalKind: goal.kind, userId }));
}
