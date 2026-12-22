import { type CompanyAsk } from "@zoonk/core/brands/billing/hold-answer-work";
import { waitForRun } from "../../_shared/run-token";
import { holdAnswerWorkStep, settleHoldStep } from "../steps/hold-steps";
import { startAnswer } from "./start-answer";

/** The follow-up that starts this placed the hold already, so asking again only finds it. */
export async function answerForCompany(asked: CompanyAsk): Promise<void> {
  const payer = await holdAnswerWorkStep(asked);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  try {
    const runId = await startAnswer({ analytics: holdId ? { holdId } : undefined, target: asked });

    await waitForRun(runId);
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
