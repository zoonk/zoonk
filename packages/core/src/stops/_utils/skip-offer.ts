import { type StudySessionBlock } from "@zoonk/db";
import { type LongTaskKind } from "../../sessions/block-identity";
import { type BlockPayload } from "../../sessions/block-payload";
import { type ActiveBlock } from "./path-facts";
import { type StopTarget } from "./stop-target";

/** What a skip passes over: its block under way, else the record that keeps it from being offered again. */
export type SkipOffer = {
  active: Pick<ActiveBlock, "id"> | null;
  kind: StudySessionBlock["kind"];
  payload: Partial<BlockPayload>;
};

const LONG_TASK_BLOCKS: Record<LongTaskKind, StudySessionBlock["kind"]> = {
  essay: "produce",
  mock: "checkpoint",
  test: "practice",
};

/**
 * A long task, a lesson that came back and an easy round aren't on the path, so a block remembers
 * their skip.
 */
export function toSkipOffer(
  target: Extract<StopTarget, { kind: "easyRound" | "longTask" | "returning" }>,
): SkipOffer {
  if (target.kind === "easyRound") {
    return { active: target.active, kind: "review", payload: { easyRoundId: target.round.id } };
  }

  if (target.kind === "longTask") {
    const { active, task } = target.longTask;
    return { active, kind: LONG_TASK_BLOCKS[task.kind], payload: { longTask: task } };
  }

  const { active, returning } = target;

  return {
    active,
    kind: "learn",
    payload:
      returning.kind === "redo"
        ? { lessonRedoId: returning.redoId, returning: "asked" }
        : { returning: "anotherWay", skillIds: [returning.skillId] },
  };
}
