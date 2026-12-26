import { type StudySessionBlock } from "@zoonk/db";
import { type StudyBlockOpening } from "../../sessions/block-opening-contract";
import { readBlockPayload } from "../../sessions/block-payload";

/**
 * Where a client opens a stop's block once it's started. A stage's mistakes open in the mistakes
 * player, on the block. The Trickster's fight opens on his intro
 * until its first answer, so the rule and the prize come before his first question wherever the
 * fight starts.
 */
export function getStopOpening({
  block,
  fightId,
  sessionId,
}: {
  block: Pick<StudySessionBlock, "id" | "kind" | "lessonId" | "payload">;
  /** The plan item of a stop that is the Trickster's fight. */
  fightId: string | null;
  sessionId: string;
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

  if (fightId && checkpointAnswers.length === 0) {
    return { ...ids, kind: "challenge", planItemId: fightId };
  }

  return { ...ids, kind: "checkpoint" };
}
