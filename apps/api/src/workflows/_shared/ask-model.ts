import { type CallAnswer, type CallTurn } from "@zoonk/ai/batched-call";
import { sleep } from "workflow";
import { repeatUntil } from "./repeat-until";
import { isBatchPendingStep } from "./steps/batch-steps";

const POLL = "10m";
/** A batch ends within a day, answered or not. */
const MAX_POLLS = 150;

/**
 * One model call for work somebody may need now, or that can wait a day for about half the price. The step that
 * reads a batch stops one that never ended, and asks at the usual price for what it didn't answer.
 */
export async function askModel<T>({
  ask,
  canWait,
}: {
  ask: (turn: CallTurn) => Promise<CallAnswer<T>>;
  canWait: boolean;
}): Promise<T> {
  const first = await ask(canWait ? "start" : "now");

  if ("answer" in first) {
    return first.answer;
  }

  const { batchId } = first;

  await repeatUntil({
    done: (isPending) => !isPending,
    run: async () => {
      await sleep(POLL);
      return isBatchPendingStep(batchId);
    },
    times: MAX_POLLS,
  });

  const read = await ask({ batchId });

  if ("answer" in read) {
    return read.answer;
  }

  throw new Error("A batch that was read started another");
}
