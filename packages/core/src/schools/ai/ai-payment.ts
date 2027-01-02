import "server-only";
import { type AiPayment } from "../../ai-calls/school-ai-days";
import { getPot } from "../../library/official-units/claim-writing";
import { type SchoolFacts } from "../access/school-facts";
import { findSpentTrial } from "../plans/plan-amounts";
import { isPaid } from "./ai-stop";

/** A month's, for every trial together, and for one of them. */
const TRIALS_MONTH_USD = 250;
const TRIAL_USD = 50;

export async function findAiPayment({
  now,
  school: { id, plan },
}: {
  now: Date;
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<AiPayment> {
  if (isPaid(plan)) {
    return { limits: [], payer: "contract", planId: plan.subscriptionId ?? id };
  }

  const trialId = await findSpentTrial({ now, plan });
  const subscriptionId = trialId ?? id;
  const pot = getPot({ limitUsd: TRIALS_MONTH_USD, now, payer: "trial" });

  return {
    limits: [{ ...pot, limitUsd: TRIAL_USD, where: { subscriptionId } }, pot],
    payer: "trial",
    planId: subscriptionId,
  };
}
