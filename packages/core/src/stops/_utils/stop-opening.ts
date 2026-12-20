import { type StudySessionBlock } from "@zoonk/db";
import { type StudyBlockOpening } from "../../sessions/block-opening-contract";
import { readBlockPayload } from "../../sessions/block-payload";
import { type GoalStop } from "../goal-next-contract";

/**
 * Where a client opens a stop's block once it's started. A stage's mistakes open in the mistakes
 * player, on the block. The Trickster's fight opens on his intro
 * until its first answer, so the rule and the prize come before his first question wherever the
 * fight starts.
 */
export function getStopOpening({
  block,
  sessionId,
  stop,
}: {
  block: Pick<StudySessionBlock, "id" | "kind" | "lessonId" | "payload">;
  sessionId: string;
  stop: Pick<GoalStop, "kind" | "planItemId">;
}): StudyBlockOpening {
  const ids = { blockId: block.id, sessionId };

  if (block.kind === "learn" && block.lessonId) {
    return { ...ids, kind: "lesson", lessonId: block.lessonId };
  }

  if (block.kind === "produce") {
    return { ...ids, kind: "essay" };
  }

  if (block.kind !== "checkpoint") {
    return readBlockPayload(block).mistakeIds.length > 0
      ? { ...ids, kind: "mistakesPractice" }
      : { ...ids, kind: "session" };
  }

  const { checkpoint, checkpointAnswers } = readBlockPayload(block);

  if (checkpoint?.mock) {
    return { ...ids, kind: "mock" };
  }

  if (stop.kind === "trickster" && stop.planItemId && checkpointAnswers.length === 0) {
    return { ...ids, kind: "challenge", planItemId: stop.planItemId };
  }

  return { ...ids, kind: "checkpoint" };
}
