import { type StudySessionBlock } from "@zoonk/db";
import { isLearnerSkipped } from "../../sessions/block-payload";

export function canMoveChallengeBlock(block: Pick<StudySessionBlock, "payload" | "status">) {
  return block.status === "pending" || isLearnerSkipped(block);
}
