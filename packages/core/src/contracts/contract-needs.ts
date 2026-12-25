import { type ContractPayment, type OrganizationContract } from "@zoonk/db";
import { addIsoDays, daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { type PlanNow } from "./find-plans";
import { listAskedPayments } from "./payment-days";

/** When our team hears that a contract is about to end. A trial is shorter, so later. */
const SOON_DAYS = 60;
const TRIAL_SOON_DAYS = 14;
/** How long an ended one still asks for a call. */
const JUST_ENDED_DAYS = 30;

export type StoredContract = Pick<
  OrganizationContract,
  "createdAt" | "endsOn" | "id" | "people" | "price" | "startsOn" | "state" | "subscriptionId"
> & { payments: Pick<ContractPayment, "amount" | "dueOn" | "paidOn">[] };

export type ContractStage =
  | "active"
  | "asked"
  | "declined"
  | "ended"
  | "neverStarted"
  | "trial"
  | "upcoming";

/** What our team has to do about a customer. None of them closes anything. */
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

/**
 * The one a customer's page is about: what runs now, then what comes, what they asked for and what they had.
 * Null while something else runs, such as a card or their network's plan, and theirs are only history.
 */
export function pickContract<Contract extends StoredContract>(
  contracts: readonly Contract[],
  { current, last, next }: PlanNow,
): Contract | null {
  const contractOf = (plan: PlanNow["current"]) =>
    (plan && contracts.find(({ subscriptionId }) => subscriptionId === plan.id)) ?? null;

  if (current) {
    return contractOf(current);
  }

  const [asked] = contracts
    .filter(({ state }) => state === "asked")
    .toSorted((a, b) => Number(b.createdAt) - Number(a.createdAt));

  return contractOf(next) ?? asked ?? contractOf(last);
}

function findEnd(contracts: readonly StoredContract[], today: string): ContractNeed[] {
  const last = contracts
    .filter(({ endsOn, startsOn }) => startsOn && endsOn && endsOn >= startsOn)
    .toSorted((a, b) => Number(b.endsOn) - Number(a.endsOn))[0];

  if (!last?.endsOn) {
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

/** Everything about one customer that needs a person, the most pressing first. */
export function listContractNeeds({
  contracts,
  people,
  plan,
  today,
}: {
  contracts: readonly StoredContract[];
  /** How many there are now where the running one covers. Null while nobody counted. */
  people: number | null;
  plan: PlanNow;
  /** The customer's own day. */
  today: string;
}): ContractNeed[] {
  const asked = contracts
    .filter(({ state }) => state === "asked")
    .map(({ createdAt }): ContractNeed => ({ kind: "asked", since: createdAt }));

  const agreed = contracts.filter(({ state }) => state === "agreed");

  const [oldestDue] = agreed
    .flatMap((contract) => listAskedPayments(contract))
    .filter(({ amount, dueOn, paidOn }) => !paidOn && amount !== 0n && toIsoDay(dueOn) < today)
    .map(({ dueOn }) => toIsoDay(dueOn))
    .toSorted();

  const running = plan.current && pickContract(agreed, plan);
  const isOther = plan.current !== null && running === null;
  const over = people !== null && running?.people ? people - running.people : 0;

  return [
    ...asked,
    ...(oldestDue
      ? [{ days: daysBetweenIsoDays({ from: oldestDue, to: today }), kind: "late" as const }]
      : []),
    ...(isOther ? [] : findEnd(agreed, today)),
    ...(over > 0 ? [{ kind: "over" as const, people: over }] : []),
  ];
}

/** The first day a plan can start without touching the one that runs. */
export function getDayAfter(contract: Pick<StoredContract, "endsOn">): string | null {
  return contract.endsOn && addIsoDays({ day: toIsoDay(contract.endsOn), days: 1 });
}
