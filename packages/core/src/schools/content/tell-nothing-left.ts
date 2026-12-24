import "server-only";
import { reportFailure } from "@zoonk/utils/logger";
import { findPlanSize } from "../../contracts/find-plans";
import { type ContentLimit, type ContentPayment } from "../../library/official-units/claim-writing";
import { takeTry } from "../access/daily-tries";

/**
 * Our team hears that a plan, or the pot of all trials, has nothing left, before a teacher notices: once a day
 * for each, by id and never by a school's name. A trial that used up its own is only a trial.
 */
export async function tellNothingLeft({
  full,
  payment: { payer, subscriptionId },
}: {
  full: readonly ContentLimit[];
  payment: ContentPayment;
}): Promise<void> {
  const isTrialsPot = full.some(({ where }) => where.payer === "trial");

  if (payer !== "contract" && !isTrialsPot) {
    return;
  }

  const whose = payer === "contract" && subscriptionId ? subscriptionId : "trials";

  if (!(await takeTry({ key: `school-content-full:${whose}`, limit: 1 }))) {
    return;
  }

  const plan = whose === "trials" ? null : await findPlanSize(whose);

  reportFailure("Nothing is left for new school content", {
    key: whose === "trials" ? "trials" : "plan",
    tags: plan ? { "contract.id": plan.contractId ?? "card", "subscription.id": whose } : undefined,
  });
}
