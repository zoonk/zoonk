import "server-only";
import { hasUnitCalls, isCallLocked } from "./call-access";
import { type OwnedChallenge, findChallengeBlock, isChallengeCall } from "./owned-challenge";

export async function needsPlus(challenge: OwnedChallenge): Promise<boolean> {
  const { goal, userId } = challenge;

  if (
    !isChallengeCall(challenge) ||
    challenge.item.status === "done" ||
    challenge.item.status === "testedOut"
  ) {
    return false;
  }

  const block = await findChallengeBlock({ challenge });

  return block?.status === "active"
    ? isCallLocked({ block, goalKind: goal.kind, userId })
    : !(await hasUnitCalls({ goalKind: goal.kind, userId }));
}
