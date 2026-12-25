import { after, before } from "./model-calendar";
import { type PlanCase, type Way, isCard } from "./plan-cases";
import { toContract } from "./plan-steps";

export const FIRST_DAY = "2027-01-10";
const CARD_TURNS_ON = "2027-02-10";
const CONTRACT_MIDDLE = "2027-02-20";
const CARD_MIDDLE = "2027-01-25";
const FAILING_MIDDLE = "2027-02-18";
const CARD_LAST = "2027-02-09";
const FAILING_LAST = "2027-03-09";
const NEXT_AFTER_CARD = "2027-03-20";
const NEXT_AFTER_NONE = "2027-01-30";

/** The first goes on past its last day until the next one starts. */
const DAYS_BETWEEN = 11;

/** The day of the plan now that something changes on. */
export function findChangeDay({ next, now, when }: PlanCase): string {
  const isContract = now !== "none" && !isCard(now);
  const isFailing = now === "card that fails";

  if (
    when === "on the day its month turns" ||
    (now === "canceled card" && when === "on its last day")
  ) {
    return CARD_TURNS_ON;
  }

  if (when === "on its first day") {
    return isFailing ? CARD_TURNS_ON : FIRST_DAY;
  }

  if (when === "in the middle") {
    const byCard = isFailing ? FAILING_MIDDLE : CARD_MIDDLE;
    return isContract ? CONTRACT_MIDDLE : byCard;
  }

  if (next) {
    return before(findNextStart(now));
  }

  const byCard = isFailing ? FAILING_LAST : CARD_LAST;
  return isContract ? findEnd(now) : byCard;
}

const findEnd = (way: Way) => toContract(way, { from: FIRST_DAY, name: "" }).end;

export function findNextStart(now: PlanCase["now"]): string {
  if (now === "none") {
    return NEXT_AFTER_NONE;
  }

  return isCard(now) ? NEXT_AFTER_CARD : after(findEnd(now), DAYS_BETWEEN);
}

/** The plan it has, and the one that waits, whose first payment comes early. */
