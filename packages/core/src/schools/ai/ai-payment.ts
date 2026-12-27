import "server-only";
import { type AiPayment } from "../../ai-calls/school-ai-days";
import { findOwnTrial } from "../../contracts/find-plans";
import { getPot } from "../../library/official-units/claim-writing";
import { type SchoolFacts } from "../access/school-facts";
import { isPaid } from "./ai-stop";

/** A month's, for every trial together, and for one of them. */
const TRIALS_MONTH_USD = 250;
export const TRIAL_USD = 50;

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

  // A card added to a trial goes on with the same amount.
  const trialId = plan.isCard ? await findOwnTrial(id, "schools") : null;
  const subscriptionId = trialId ?? plan.subscriptionId ?? id;
  const pot = getPot({ limitUsd: TRIALS_MONTH_USD, now, payer: "trial" });

  return {
    limits: [{ ...pot, limitUsd: TRIAL_USD, where: { subscriptionId } }, pot],
    payer: "trial",
    planId: subscriptionId,
  };
}
