import { addIsoDays, daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { type Contract, pickContract } from "./contract";

const SOON_DAYS = 60;
const TRIAL_SOON_DAYS = 14;
const JUST_ENDED_DAYS = 30;

export type ContractNeed =
  | { days: number; kind: "ended" | "endsSoon" | "late" | "trialEndsSoon" }
  | { kind: "asked"; since: Date }
  | { kind: "over"; people: number };

/** The last day anything was agreed for, by the contract that has it. */
function findEnd(contracts: readonly Contract[], today: string): ContractNeed[] {
  const [last] = contracts
    .filter(({ state }) => state === "agreed")
    .flatMap(({ endsOn, price, stopsOn }) => {
      const day = stopsOn ?? endsOn;
      return day ? [{ day, price }] : [];
    })
    .toSorted((a, b) => Number(b.day) - Number(a.day));

  if (!last) {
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

export function listContractNeeds({
  contracts,
  people,
  today,
}: {
  contracts: readonly Contract[];
  people: number | null;
  today: string;
}): ContractNeed[] {
  const asked = contracts
    .filter(({ stage }) => stage === "asked")
    .map(({ createdAt }): ContractNeed => ({ kind: "asked", since: createdAt }));

  const [oldestDue] = contracts
    .flatMap(({ payments }) => payments)
    .filter(({ isLate }) => isLate)
    .map(({ dueOn }) => toIsoDay(dueOn))
    .toSorted();

  const current = pickContract(contracts.filter(({ state }) => state === "agreed"));
  const over = people !== null && current?.people ? people - current.people : 0;

  return [
    ...asked,
    ...(oldestDue
      ? [{ days: daysBetweenIsoDays({ from: oldestDue, to: today }), kind: "late" as const }]
      : []),
    ...findEnd(contracts, today),
    ...(over > 0 ? [{ kind: "over" as const, people: over }] : []),
  ];
}

export function getDayAfter(contract: Pick<Contract, "endsOn">): string | null {
  return contract.endsOn && addIsoDays({ day: toIsoDay(contract.endsOn), days: 1 });
}
