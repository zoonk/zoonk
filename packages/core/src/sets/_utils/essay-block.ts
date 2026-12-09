import "server-only";
import { loadSessionProduce } from "../../exams/essays/_utils/load-produce";
import { toProduceBlock } from "../../exams/essays/produce-block";
import {
  type WritingSupplyInput,
  loadWritingSupply,
} from "../../library/items/writing-prompt-pool";
import { type StopBlockPlan, type StopInput } from "./stop-blocks";

/** An essay stop serves the written task the learner is due, once a prompt for it is written. */
export async function planEssay({
  afterWriting,
  facts,
  goal,
}: StopInput & { afterWriting: boolean }): Promise<StopBlockPlan> {
  const produce = await loadSessionProduce({
    goal,
    onDemand: true,
    planGraph: facts.graph,
    planSettings: facts.settings,
    today: facts.today,
    userId: goal.userId,
  });

  if (!produce) {
    return { status: "nothing" };
  }

  const input: WritingSupplyInput = {
    count: 1,
    goalId: goal.id,
    skillId: produce.unit === "drill" ? produce.skillId : undefined,
    taskKey: produce.taskKey,
    unit: produce.unit,
    userId: goal.userId,
  };

  // A second try starts the block either way, so a prompt that couldn't be written is asked for there.
  const supply = afterWriting ? null : await loadWritingSupply(input);

  return supply && supply.missing > 0
    ? { input, status: "essayNotWritten" }
    : { block: toProduceBlock(produce), starts: true, status: "ready" };
}
