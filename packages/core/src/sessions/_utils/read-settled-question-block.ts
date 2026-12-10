import "server-only";
import { type ProgressChange } from "../../stats/credit-activity";
import { readBlockPayload } from "../block-payload";
import { type SettleInput, prepareQuestionBlock } from "./prepare-question-block";
import { countOpenedCapsules } from "./session-answers";
import { type QuestionBlockSettlement } from "./settle-question-block";

/** Replayed settlements have no Energy delta because only their first finish celebrates it. */
type SettledQuestionBlock =
  | {
      settlement: Omit<QuestionBlockSettlement, "energy" | "seconds"> & {
        energy: ProgressChange | null;
      };
      status: "ready";
    }
  | { status: "blockFinished" };

/** Read-only replay of stored rewards; must not write or pay them again. */
export async function readSettledQuestionBlock(owned: SettleInput): Promise<SettledQuestionBlock> {
  const prepared = await prepareQuestionBlock(owned);
  const payload = readBlockPayload(owned.block);
  const reward = payload.milestoneReward;

  if (typeof prepared === "string" || !reward) {
    return { status: "blockFinished" };
  }

  return {
    settlement: {
      answers: prepared.own,
      brainPower: owned.block.brainPower,
      brainPowerBefore: reward.brainPower.before,
      capsulesOpened: countOpenedCapsules(prepared),
      checkpoint: prepared.checkpoint,
      correct: prepared.correct,
      energy: null,
      payload,
      topHyperdrive: prepared.scored.topLevel,
      total: prepared.own.length,
    },
    status: "ready",
  };
}
