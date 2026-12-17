import "server-only";
import { loadProduce } from "../../exams/essays/_utils/load-produce";
import { toProduceBlock } from "../../exams/essays/produce-block";
import {
  type WritingSupplyInput,
  loadWritingSupply,
} from "../../library/items/writing-prompt-pool";
import { type CurrentLongTask } from "./current-block";
import { type StopBlockPlan, type StopInput } from "./stop-block-plan";

/** The written task an essay stop serves: the one the learner is due. It writes nothing. */
export async function loadEssayTask({
  facts,
  goal,
  readBlueprint,
}: Pick<StopInput, "facts" | "goal" | "readBlueprint">) {
  return loadProduce({
    blueprint: await readBlueprint?.(),
    goal,
    planGraph: facts.graph,
    planSettings: facts.settings,
    userId: goal.userId,
  });
}

/** An essay stop serves the written task the learner is due, once a prompt for it is written. */
export async function planEssay({
  afterWriting = false,
  facts,
  goal,
  longTask,
  readBlueprint,
}: StopInput & { longTask: CurrentLongTask }): Promise<StopBlockPlan> {
  const produce = await loadEssayTask({ facts, goal, readBlueprint });

  if (!produce) {
    return { questions: 1, skillIds: [], status: "questionsNotWritten" };
  }

  const block = toProduceBlock(produce);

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
    : {
        block: { ...block, payload: { ...block.payload, longTask: longTask.task } },
        starts: true,
        status: "ready",
      };
}
