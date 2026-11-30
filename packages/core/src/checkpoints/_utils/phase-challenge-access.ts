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

type PhaseBlock = Pick<StudySessionBlock, "kind" | "payload" | "status">;

/** Only a call the learner hasn't started locks without Plus; one started or finished stays theirs. */
function isLockedPhaseChallenge(block: PhaseBlock): boolean {
  return (
    block.status === "pending" &&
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

/** Only a language plan locks its challenges, so the blocks it hides are its calls. */
export function withoutLockedPhaseChallenges<Block extends PhaseBlock>({
  blocks,
  phaseChallengesRequired,
}: {
  blocks: readonly Block[];
  phaseChallengesRequired: boolean;
}): Block[] {
  if (phaseChallengesRequired) {
    return [...blocks];
  }

  return blocks.filter((block) => !isLockedPhaseChallenge(block));
}

export async function loadVisiblePhaseBlocks<Block extends PhaseBlock>({
  blocks,
  goal,
  readSubscription,
  userId,
}: {
  blocks: Block[];
  goal: Pick<Goal, "kind"> | null;
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<Block[]> {
  if (goal?.kind !== "language" || !blocks.some((block) => isLockedPhaseChallenge(block))) {
    return blocks;
  }

  return withoutLockedPhaseChallenges({
    blocks,
    phaseChallengesRequired: await arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription,
      userId,
    }),
  });
}

export function shouldRefillAfterEntitlementLapse({
  blocks,
  phaseChallengesRequired,
}: {
  blocks: readonly PhaseBlock[];
  phaseChallengesRequired: boolean;
}): boolean {
  return withoutLockedPhaseChallenges({ blocks, phaseChallengesRequired }).length < blocks.length;
}
