import "server-only";
import { type AiPayment } from "../../ai-calls/school-ai-days";
import { findOwnTrial } from "../../contracts/find-plans";
import { getPot } from "../../library/official-units/claim-writing";
import { type SchoolFacts, listSchoolsOfItsPeople } from "../access/school-facts";
import { hasFixedAmount } from "./ai-stop";

/** A month's, for every teacher with no plan together, and the most of it one of them takes. */
const ALONE_MONTH_USD = 50;
const ALONE_TEACHER_USD = 1;
/** A month's, for every trial together, and for one of them. */
const TRIALS_MONTH_USD = 50;
const TRIAL_USD = 10;

export async function findAiPayment({
  now,
  school: { id, plan },
}: {
  now: Date;
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<AiPayment> {
  if (!hasFixedAmount(plan)) {
    return { limits: [], payer: "contract", planId: plan.subscriptionId ?? id };
  }

  if (!plan.isTrial) {
    const organizationIds = await listSchoolsOfItsPeople(id);

    return {
      limits: [
        getPot({ limitUsd: ALONE_TEACHER_USD, now, organizationIds, payer: "alone" }),
        getPot({ limitUsd: ALONE_MONTH_USD, now, payer: "alone" }),
      ],
      payer: "alone",
      planId: id,
    };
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
