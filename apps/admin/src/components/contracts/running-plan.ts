import { formatDay } from "@/lib/format";
import { addIsoDays } from "@zoonk/utils/calendar-day";

/** A plan somebody has now or later, as the form that gives another one needs to know it. */
export type RunningPlan = {
  /** Which places it covers. Empty means all of them. */
  covers: string[];
  /** Null for one paid by card, which renews. */
  endsOn: string | null;
  id: string;
  isCard: boolean;
  /** Its page has a way to stop the card, so staff don't need Stripe. */
  isCardStoppedHere?: boolean;
  /** By whoever they belong to, who signed for others too. */
  isLent: boolean;
  /** Theirs, and not one of the places inside. */
  isOwn: boolean;
  plan: string;
  signer: string;
  startsOn: string;
};

type Asked = { coveredIds: readonly string[]; endsOn: string; startsOn: string };

function isOnSameDays(plan: RunningPlan, { coveredIds, endsOn, startsOn }: Asked): boolean {
  const sharesPlaces =
    coveredIds.length === 0 ||
    plan.covers.length === 0 ||
    plan.covers.some((id) => coveredIds.includes(id));

  return (
    sharesPlaces && plan.startsOn <= endsOn && (plan.endsOn === null || startsOn <= plan.endsOn)
  );
}

export type PlanClash = { blocks: boolean; ids: string[]; words: string | null };

function toWords(plan: RunningPlan, startsOn: string): string {
  if (plan.isCard) {
    return plan.isCardStoppedHere
      ? `${plan.signer} pays by card. Stop the card first, in the menu beside this button.`
      : `${plan.signer} pays by card until you cancel it in Stripe.`;
  }

  if (plan.isLent) {
    return `${plan.signer} has a plan that covers it on these days. Change that one.`;
  }

  const whose = plan.isOwn ? "The plan it has" : `${plan.signer}’s own plan`;

  if (plan.startsOn >= startsOn) {
    return `${whose}, from ${formatDay(new Date(plan.startsOn))}, won’t start.`;
  }

  const lastDay = formatDay(new Date(addIsoDays({ day: startsOn, days: -1 })));
  return `${whose} stops on ${lastDay}.`;
}

/** Which plans the new one would stop, said before anybody signs. */
export function findClash(plans: readonly RunningPlan[], asked: Asked): PlanClash {
  const met =
    asked.startsOn && asked.endsOn ? plans.filter((plan) => isOnSameDays(plan, asked)) : [];

  return {
    blocks: met.some(({ isCard, isLent }) => isCard || isLent),
    ids: met.map(({ id }) => id),
    words: met.map((plan) => toWords(plan, asked.startsOn)).join(" ") || null,
  };
}
