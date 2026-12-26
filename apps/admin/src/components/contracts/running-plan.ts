import { formatDay } from "@/lib/format";
import {
  type HeldPlan,
  type PlanFamily,
  findChanged,
  leavesOthers,
} from "@zoonk/core/contracts/plan-changes";
import { addDays } from "@zoonk/utils/calendar-day";

/** `signer` is whoever has it, by name. */
export type RunningPlan = HeldPlan & { signer: string };

export type PlanHolder = PlanFamily & {
  /** The contract stops the card by itself, so staff don't need Stripe. */
  areCardsStoppedHere: boolean;
  /** Who the new contract is for. */
  ownerId: string;
};

type Asked = { coveredIds: string[]; endsOn: string; startsOn: string };

export type PlanClash = { blocks: boolean; ids: string[]; words: string | null };

/** What core refuses to do unless we said it here, so both ask the same question. */
export function findClash({
  asked: { coveredIds, endsOn, startsOn },
  holder,
  plans,
}: {
  asked: Asked;
  holder: PlanHolder;
  plans: readonly RunningPlan[];
}): PlanClash {
  if (!startsOn || !endsOn) {
    return { blocks: false, ids: [], words: null };
  }

  const { areCardsStoppedHere, ownerId } = holder;
  const first = new Date(startsOn);
  const asked = { coveredIds, endsOn: new Date(endsOn), referenceId: ownerId, startsOn: first };
  const { stops, takesBack } = findChanged({ asked, family: holder, plans });
  const isLent = (plan: RunningPlan) => leavesOthers({ asked, family: holder, plan });
  const lastDay = formatDay(addDays(first, -1));

  const nameOf = ({ referenceId, signer }: RunningPlan) =>
    referenceId === ownerId ? "The plan" : `${signer}’s own plan`;

  const describeStop = (plan: RunningPlan) => {
    if (plan.isCard) {
      return areCardsStoppedHere
        ? `Its card pays until ${lastDay}, then this plan starts.`
        : `${plan.signer} pays by card until you cancel it in Stripe.`;
    }

    return isLent(plan)
      ? `${plan.signer} has a plan that covers it on these days. Change that one.`
      : `${nameOf(plan)} it has stops on ${lastDay}.`;
  };

  const words = [
    ...takesBack.map((plan) =>
      isLent(plan)
        ? `${plan.signer} has a plan that covers it on these days. Change that one.`
        : `${nameOf(plan)} from ${formatDay(plan.startsOn)} is taken back.`,
    ),
    ...stops.map((plan) => describeStop(plan)),
  ];

  const changed = [...takesBack, ...stops];

  return {
    blocks: changed.some((plan) => (plan.isCard && !areCardsStoppedHere) || isLent(plan)),
    ids: changed.map(({ id }) => id),
    words: words.join(" ") || null,
  };
}
