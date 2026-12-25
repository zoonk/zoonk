import { type ContractPayment, type OrganizationContract } from "@zoonk/db";
import {
  addDays,
  addIsoDays,
  daysBetweenIsoDays,
  earliest,
  toIsoDay,
} from "@zoonk/utils/calendar-day";
import { listContractDays } from "./contract-runs";

const SOON_DAYS = 60;
const TRIAL_SOON_DAYS = 14;
const JUST_ENDED_DAYS = 30;

export type StoredContract = Pick<
  OrganizationContract,
  | "coveredIds"
  | "createdAt"
  | "endedWhy"
  | "endsOn"
  | "id"
  | "people"
  | "price"
  | "startsOn"
  | "state"
  | "subscriptionId"
> & { payments: Pick<ContractPayment, "amount" | "dueOn" | "paidOn">[] };

export type ContractStage =
  | "active"
  | "asked"
  | "declined"
  | "ended"
  | "neverStarted"
  | "trial"
  | "upcoming";

export type ContractNeed =
  | { days: number; kind: "ended" | "endsSoon" | "late" | "trialEndsSoon" }
  | { kind: "asked"; since: Date }
  | { kind: "over"; people: number };

export function getContractStage(contract: StoredContract, today: string): ContractStage {
  const { endsOn, price, startsOn, state } = contract;

  if (state !== "agreed" || !startsOn || !endsOn) {
    return state === "declined" ? "declined" : "asked";
  }

  if (endsOn < startsOn) {
    return "neverStarted";
  }

  if (toIsoDay(startsOn) > today) {
    return "upcoming";
  }

  if (toIsoDay(endsOn) < today) {
    return "ended";
  }

  return price === null ? "trial" : "active";
}

const FIRST: ContractStage[] = ["active", "trial", "upcoming", "asked", "ended"];

export function pickContract<Contract extends StoredContract>(
  contracts: readonly Contract[],
  today: string,
): Contract | null {
  const newest = contracts.toSorted(
    (a, b) => Number(b.startsOn ?? b.createdAt) - Number(a.startsOn ?? a.createdAt),
  );

  return (
    FIRST.flatMap((stage) =>
      newest.filter((contract) => getContractStage(contract, today) === stage),
    )[0] ?? null
  );
}

function findEnd(contracts: readonly StoredContract[], today: string): ContractNeed[] {
  // One that another takes the place of ends there, though nothing is written on it before that.
  const [last] = listContractDays(contracts)
    .flatMap(({ contract: { endsOn, price }, endsAt }) =>
      endsOn ? [{ endsOn: endsAt ? earliest(endsOn, addDays(endsAt, -1)) : endsOn, price }] : [],
    )
    .toSorted((a, b) => Number(b.endsOn) - Number(a.endsOn));

  if (!last) {
    return [];
  }

  const days = daysBetweenIsoDays({ from: today, to: toIsoDay(last.endsOn) });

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
  contracts: readonly StoredContract[];
  people: number | null;
  today: string;
}): ContractNeed[] {
  const asked = contracts
    .filter(({ state }) => state === "asked")
    .map(({ createdAt }): ContractNeed => ({ kind: "asked", since: createdAt }));

  const agreed = contracts.filter(({ state }) => state === "agreed");

  // One whose amount nobody knows yet can't have come, so it isn't late.
  const [oldestDue] = agreed
    .flatMap(({ payments }) => payments)
    .filter(({ amount, dueOn, paidOn }) => !paidOn && amount && toIsoDay(dueOn) < today)
    .map(({ dueOn }) => toIsoDay(dueOn))
    .toSorted();

  const running = pickContract(agreed, today);
  const over = people !== null && running?.people ? people - running.people : 0;

  return [
    ...asked,
    ...(oldestDue
      ? [{ days: daysBetweenIsoDays({ from: oldestDue, to: today }), kind: "late" as const }]
      : []),
    ...findEnd(agreed, today),
    ...(over > 0 ? [{ kind: "over" as const, people: over }] : []),
  ];
}

export function getDayAfter(contract: Pick<StoredContract, "endsOn">): string | null {
  return contract.endsOn && addIsoDays({ day: toIsoDay(contract.endsOn), days: 1 });
}
