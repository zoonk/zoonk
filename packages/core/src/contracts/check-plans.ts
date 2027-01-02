import { type ContractProduct } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { PRODUCT_CONTRACTS } from "./contract";
import {
  type HeldPlan,
  type PlanFamily,
  findChanged,
  findFirstStart,
  leavesOthers,
} from "./plan-changes";

export type Signer = PlanFamily & { timeZone: string };
type NewPlan = Parameters<typeof findChanged>[0]["asked"];

/** Why these days can't be a contract's, for our team. Null when they can. */
export function checkPlans({
  asked,
  endsCards,
  family,
  plans,
  product,
  stops,
}: {
  asked: NewPlan;
  endsCards: boolean;
  family: Signer;
  plans: readonly HeldPlan[];
  product: ContractProduct;
  stops: readonly string[];
}) {
  if (!PRODUCT_CONTRACTS[product].startsInPast) {
    const today = getDateInTimeZone({ date: new Date(), timeZone: family.timeZone });
    const first = findFirstStart(plans, today);

    if (asked.startsOn < first) {
      return { message: `Start it on ${toIsoDay(first)} or later.`, status: "invalid" as const };
    }
  }

  const changed = Object.values(findChanged({ asked, family, plans })).flat();

  if (!endsCards && changed.some(({ isCard }) => isCard)) {
    return { plans: changed, status: "paidByCard" as const };
  }

  if (changed.some((plan) => leavesOthers({ asked, family, plan }))) {
    return { plans: changed, status: "coversOthers" as const };
  }

  return changed.some(({ id }) => !stops.includes(id))
    ? { plans: changed, status: "hasPlan" as const }
    : null;
}
