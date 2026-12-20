import "server-only";
import { type Goal, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { type LongTaskKind } from "../../sessions/block-identity";
import { type BlockPayload } from "../../sessions/block-payload";
import { type ActiveBlock, type PathFacts } from "./path-facts";
import { type MistakesInputs, findStageMistakes, hasEligibleMistake } from "./stage-mistakes";
import { type StopTarget } from "./stop-target";

/** What a skip passes over: its block under way, else the record that keeps it from being offered again. */
export type SkipOffer = {
  active: Pick<ActiveBlock, "id"> | null;
  /** The stage whose mistakes it passes over, which claims them for good. */
  claim?: Pick<StudySessionBlock, "mistakesPlanId" | "mistakesStage">;
  kind: StudySessionBlock["kind"];
  payload: Partial<BlockPayload>;
};

const LONG_TASK_BLOCKS: Record<LongTaskKind, StudySessionBlock["kind"]> = {
  essay: "produce",
  mock: "checkpoint",
  test: "practice",
};

/** A long task and a lesson that came back aren't on the path, so a block remembers their skip. */
export function toSkipOffer(
  target: Extract<StopTarget, { kind: "longTask" | "returning" }>,
): SkipOffer {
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

/**
 * A stage's mistakes: the run under way for it, or the offer at its start while a mistake is there to
 * fix, which a skip claims for good. A skip that names an offer with nothing to fix claims nothing.
 */
export async function toMistakesSkipOffer(
  tx: TransactionClient,
  {
    facts,
    goal,
    inputs,
    stage,
  }: { facts: PathFacts; goal: Goal; inputs?: MistakesInputs; stage: number },
): Promise<SkipOffer | null> {
  const found = await findStageMistakes({ client: tx, facts, goal, stage });

  if (!found) {
    return null;
  }

  const offered =
    found.active !== null ||
    (inputs !== undefined && (await hasEligibleMistake({ client: tx, facts, goal, inputs })));

  const claim = { mistakesPlanId: facts.planId, mistakesStage: stage };

  return offered ? { active: found.active, claim, kind: "practice", payload: {} } : null;
}
