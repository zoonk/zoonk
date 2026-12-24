import "server-only";
import { type Goal, type StudySessionBlock } from "@zoonk/db";
import { type PlusReader, findGoalPlus } from "../../lookahead/learner-lookahead";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";

type CallGoal = Pick<Goal, "id" | "kind" | "userId">;

/**
 * Whether a language unit closes with its call for this learner: a practice stands in for it
 * without Plus. Writes keep the fresh check; GET reads pass `readPlus`.
 */
export async function hasUnitCalls({
  goal: { id, kind, userId },
  readPlus = findGoalPlus,
}: {
  goal: CallGoal;
  readPlus?: PlusReader;
}): Promise<boolean> {
  return kind === "language" && (await readPlus(userId, id)) !== null;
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
  goal,
}: {
  block: CallBlock;
  goal: CallGoal;
}): Promise<boolean> {
  return isUnstartedCall(block) && goal.kind === "language" && !(await hasUnitCalls({ goal }));
}
