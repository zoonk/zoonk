import "server-only";
import { type Goal, type StudySessionBlock } from "@zoonk/db";
import { findActiveSubscription } from "../../auth/subscription";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";

/**
 * Whether a language unit closes with its call for this learner: a practice stands in for it
 * without Plus. Writes keep the fresh check; GET reads pass `readActiveSubscription`.
 */
export async function hasUnitCalls({
  goalKind,
  readSubscription = findActiveSubscription,
  userId,
}: {
  goalKind: Goal["kind"];
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<boolean> {
  return goalKind === "language" && Boolean(await readSubscription(userId));
}

type CallBlock = Pick<StudySessionBlock, "kind" | "payload" | "startedAt" | "status">;

/** Only a call the learner hasn't started locks without Plus; one started or finished stays theirs. */
function isUnstartedCall(block: CallBlock): boolean {
  return (
    block.startedAt === null &&
    block.kind === "checkpoint" &&
    isCallCheckpoint({ checkpoint: readBlockPayload(block).checkpoint, goalKind: "language" })
  );
}

export async function isCallLocked({
  block,
  goalKind,
  readSubscription,
  userId,
}: {
  block: CallBlock;
  goalKind: Goal["kind"];
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<boolean> {
  return (
    isUnstartedCall(block) &&
    goalKind === "language" &&
    !(await hasUnitCalls({ goalKind, readSubscription, userId }))
  );
}
