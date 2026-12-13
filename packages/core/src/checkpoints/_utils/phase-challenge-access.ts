import "server-only";
import { type Goal, type StudySessionBlock } from "@zoonk/db";
import { findActiveSubscription } from "../../auth/subscription";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";

/**
 * Free language plans show the Plus call, but progress never depends on a locked challenge.
 * Writes keep the fresh check; GET reads pass `readActiveSubscription`.
 */
export async function arePhaseChallengesRequired({
  goalKind,
  readSubscription = findActiveSubscription,
  userId,
}: {
  goalKind: Goal["kind"];
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<boolean> {
  return goalKind !== "language" || Boolean(await readSubscription(userId));
}

type PhaseBlock = Pick<StudySessionBlock, "kind" | "payload" | "startedAt" | "status">;

/** Only a call the learner hasn't started locks without Plus; one started or finished stays theirs. */
function isLockedPhaseChallenge(block: PhaseBlock): boolean {
  return (
    block.startedAt === null &&
    block.kind === "checkpoint" &&
    isCallCheckpoint({ checkpoint: readBlockPayload(block).checkpoint, goalKind: "language" })
  );
}

export async function isPhaseChallengeLocked({
  block,
  goalKind,
  readSubscription,
  userId,
}: {
  block: PhaseBlock;
  goalKind: Goal["kind"];
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<boolean> {
  return (
    isLockedPhaseChallenge(block) &&
    !(await arePhaseChallengesRequired({ goalKind, readSubscription, userId }))
  );
}
