import { type StudySessionBlock } from "@zoonk/db";
import { type StudyBlockOpening } from "../../sessions/block-opening-contract";
import { readBlockPayload } from "../../sessions/block-payload";

/** Where a client opens a stop's block once it's started. */
export function getStopOpening({
  block,
  sessionId,
}: {
  block: Pick<StudySessionBlock, "id" | "kind" | "lessonId" | "payload">;
  sessionId: string;
}): StudyBlockOpening {
  const ids = { blockId: block.id, sessionId };

  if (block.kind === "learn" && block.lessonId) {
    return { ...ids, kind: "lesson", lessonId: block.lessonId };
  }

  if (block.kind === "produce") {
    return { ...ids, kind: "essay" };
  }

  if (block.kind === "checkpoint") {
    return { ...ids, kind: readBlockPayload(block).checkpoint?.mock ? "mock" : "checkpoint" };
  }

  return { ...ids, kind: "session" };
}
