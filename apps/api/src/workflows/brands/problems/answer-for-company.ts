import { waitForRun } from "../../_shared/run-token";
import { holdAnswerWorkStep, settleHoldStep } from "../steps/hold-steps";
import { startAnswer } from "./start-answer";

/** The follow-up that starts this placed the hold already, so asking again only finds it. */
export async function answerForCompany(problemId: string): Promise<void> {
  const payer = await holdAnswerWorkStep(problemId);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  try {
    const runId = await startAnswer({
      analytics: holdId ? { holdId } : undefined,
      target: { id: problemId, kind: "problem" },
    });

    await waitForRun(runId);
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
