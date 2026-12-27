import "server-only";
import { reportFailure } from "@zoonk/utils/logger";
import { findPlanSize } from "../../contracts/find-plans";
import { type ContentLimit, type ContentPayment } from "../../library/official-units/claim-writing";
import { takeTry } from "../access/daily-tries";

/** The pots many share. One school's own part of one is only that school's. */
function findPot(full: readonly ContentLimit[]): "alone" | "trials" | null {
  const payers = new Set(
    full.flatMap(({ where }) => (where.organizationIds ? [] : (where.payer ?? []))),
  );

  if (payers.has("trial")) {
    return "trials";
  }

  return payers.has("alone") ? "alone" : null;
}

/**
 * Our team hears that a plan, or the pot of all trials or of all teachers alone, has nothing left, before a
 * teacher notices: once a day for each, by id and never by a school's name. A trial or a teacher that used up
 * their own part is only that, and so is a plan that used up a month's: it has more at its next bill.
 */
export async function tellNothingLeft({
  full,
  payment: { payer, subscriptionId },
}: {
  full: readonly ContentLimit[];
  payment: ContentPayment;
}): Promise<void> {
  const pot = findPot(full);
  const isOver = full.some(({ opensAt }) => opensAt === null);
  const plan = payer === "contract" && isOver ? subscriptionId : null;
  const whose = pot ?? plan;

  if (!whose || !(await takeTry({ key: `school-content-full:${whose}`, limit: 1 }))) {
    return;
  }

  const size = pot || !plan ? null : await findPlanSize(plan);

  reportFailure("Nothing is left for new school content", {
    key: pot ?? "plan",
    tags: size ? { "contract.id": size.contractId ?? "card", "subscription.id": whose } : undefined,
  });
}
