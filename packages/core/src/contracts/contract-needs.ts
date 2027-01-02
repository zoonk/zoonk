import { addIsoDays, daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { type Card } from "./card";
import { type Contract, pickContract } from "./contract";

const SOON_DAYS = 60;
const TRIAL_SOON_DAYS = 14;
const JUST_ENDED_DAYS = 30;

export type ContractNeed =
  | { days: number; kind: "ended" | "endsSoon" | "late" | "trialEndsSoon" }
  | { kind: "asked"; since: Date }
  | { kind: "over"; people: number };

type Asked = {
  /** For a product whose plans by card are on the same timeline. */
  cards?: readonly Card[];
  contracts: readonly Contract[];
  people: number | null;
  today: string;
};

/** The last day anything was agreed for, by the contract that has it. A card after it goes on by itself. */
function findEnd(
  { cards = [], contracts }: Pick<Asked, "cards" | "contracts">,
  today: string,
): ContractNeed[] {
  const [last] = contracts
    .filter(({ state }) => state === "agreed")
    .flatMap(({ endsOn, price, stopsOn }) => {
      const day = stopsOn ?? endsOn;
      return day ? [{ day, price }] : [];
    })
    .toSorted((a, b) => Number(b.day) - Number(a.day));

  if (!last || cards.some(({ startsOn }) => startsOn && startsOn > last.day)) {
    return [];
  }

  const days = daysBetweenIsoDays({ from: today, to: toIsoDay(last.day) });

  if (days < 0) {
    return days >= -JUST_ENDED_DAYS ? [{ days: -days, kind: "ended" }] : [];
  }

  if (last.price === null) {
    return days <= TRIAL_SOON_DAYS ? [{ days, kind: "trialEndsSoon" }] : [];
  }

  return days <= SOON_DAYS ? [{ days, kind: "endsSoon" }] : [];
}

export function listContractNeeds({ cards, contracts, people, today }: Asked): ContractNeed[] {
  const asked = contracts
    .filter(({ stage }) => stage === "asked")
    .map(({ createdAt }): ContractNeed => ({ kind: "asked", since: createdAt }));

  const [oldestDue] = contracts
    .flatMap(({ payments }) => payments)
    .filter(({ isLate }) => isLate)
    .map(({ dueOn }) => toIsoDay(dueOn))
    .toSorted();

  const isByCard = cards?.some(({ isOver }) => !isOver);
  const agreed = contracts.filter(({ state }) => state === "agreed");
  const current = isByCard ? null : pickContract(agreed);
  const over = people !== null && current?.people ? people - current.people : 0;

  return [
    ...asked,
    ...(oldestDue
      ? [{ days: daysBetweenIsoDays({ from: oldestDue, to: today }), kind: "late" as const }]
      : []),
    ...findEnd({ cards, contracts }, today),
    ...(over > 0 ? [{ kind: "over" as const, people: over }] : []),
  ];
}

export function getDayAfter(contract: Pick<Contract, "endsOn">): string | null {
  return contract.endsOn && addIsoDays({ day: toIsoDay(contract.endsOn), days: 1 });
}

/** How many customers need our team, and since when the first one waits. */
export function countNeeds(
  customers: readonly { needs: readonly (object | { since: Date })[] }[],
): { count: number; oldest: Date | null } {
  const waiting = customers.filter(({ needs }) => needs.length > 0);

  const [oldest] = waiting
    .flatMap(({ needs }) => needs.flatMap((need) => ("since" in need ? [need.since] : [])))
    .toSorted((a, b) => Number(a) - Number(b));

  return { count: waiting.length, oldest: oldest ?? null };
}
