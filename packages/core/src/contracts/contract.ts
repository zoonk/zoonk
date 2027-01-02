import {
  type ContractPayment,
  type ContractProduct,
  type OrganizationContract,
  type Subscription,
} from "@zoonk/db";
import { addDays, earliest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type Calendar } from "./read-contracts";

/**
 * `coversOthers`: a network signs for its schools, so one's contract can take the place of another's.
 *
 * `goesOn`: past the last day that was agreed, until our team ends it or another takes its place.
 *
 * `startsInPast`: one can be written down for days that passed. Where people and AI are counted by the month it
 * can't: those days are on somebody's bill already, or nobody counted them.
 */
export const PRODUCT_CONTRACTS = {
  brands: { countsPeople: false, coversOthers: false, goesOn: true, startsInPast: false },
  schools: { countsPeople: false, coversOthers: true, goesOn: false, startsInPast: true },
  teams: { countsPeople: true, coversOthers: false, goesOn: true, startsInPast: false },
} as const satisfies Record<
  ContractProduct,
  { countsPeople: boolean; coversOthers: boolean; goesOn: boolean; startsInPast: boolean }
>;

export type StoredContract = OrganizationContract & {
  payments: ContractPayment[];
  subscription: Pick<Subscription, "plan"> | null;
};

/** `active` and `trial` run now, `upcoming` is still to start, and `ended` is over. */
export type ContractStage =
  | "active"
  | "asked"
  | "declined"
  | "ended"
  | "takenBack"
  | "trial"
  | "upcoming";

type Payment = Omit<ContractPayment, "amount"> & {
  amount: number;
  isLate: boolean;
  /** Our team can say it came. A next installment can come early, and none after it. */
  mayBePaid: boolean;
};

/** What we know of a contract at one moment. Days are the customer's own. */
export type Contract = Omit<OrganizationContract, "aiInsideUpTo" | "price"> & {
  aiInsideUpTo: number | null;
  /** The moment the company closed, when that ended it. Its last day is that one, and nothing of it is left since. */
  closedAt: Date | null;
  /** Only what's asked for, or came already. */
  payments: Payment[];
  plan: string | null;
  price: number | null;
  stage: ContractStage;
  /** Its last day: the one our team chose, or the one before another takes its place. Null while it goes on. */
  stopsOn: Date | null;
  timeZone: string;
};

type Standing = { contract: StoredContract; startsOn: Date; stopsOn: Date | null };

/** Without the ones that take its place. */
export function findOwnEnd({
  endedOn,
  endsOn,
  product,
}: Pick<OrganizationContract, "endedOn" | "endsOn" | "product">): Date | null {
  return endedOn ?? (PRODUCT_CONTRACTS[product].goesOn ? null : endsOn);
}

/** The ones that were agreed and not taken back. Taking one back gives its place to the one before again. */
function listStanding(contracts: readonly StoredContract[]): Standing[] {
  const agreed = contracts.flatMap((contract) =>
    contract.state === "agreed" && contract.startsOn
      ? [{ contract, startsOn: contract.startsOn }]
      : [],
  );

  return agreed.map(({ contract, startsOn }) => {
    const { subscriptionId } = contract;

    const ends = [
      findOwnEnd(contract),
      ...agreed
        .filter((other) => subscriptionId && other.contract.replacesIds.includes(subscriptionId))
        .map((other) => addDays(other.startsOn, -1)),
    ].filter((day) => day !== null);

    return { contract, startsOn, stopsOn: ends.length > 0 ? earliest(...ends) : null };
  });
}

function getStage(
  { price, state }: StoredContract,
  {
    closedAt,
    standing,
    today,
  }: { closedAt: Date | null; standing: Standing | undefined; today: Date },
): ContractStage {
  if (!standing) {
    return state === "agreed" ? "asked" : state;
  }

  if (standing.startsOn > today) {
    return "upcoming";
  }

  if (closedAt || (standing.stopsOn && standing.stopsOn < today)) {
    return "ended";
  }

  return price === null ? "trial" : "active";
}

/** What was received stays, whatever happened to the contract. */
function listPayments(
  { payments, state }: StoredContract,
  { stopsOn, today }: { stopsOn: Date | null; today: Date },
): Payment[] {
  const asked = payments
    .filter(
      ({ dueOn, kind, paidOn }) =>
        paidOn || (state === "agreed" && (kind === "used" || stopsOn === null || dueOn <= stopsOn)),
    )
    .toSorted(
      (a, b) =>
        Number(a.dueOn) - Number(b.dueOn) ||
        a.kind.localeCompare(b.kind) ||
        a.id.localeCompare(b.id),
    );

  const next = asked.find(
    ({ dueOn, kind, paidOn }) => kind === "agreed" && !paidOn && dueOn >= today,
  );

  return asked.map((payment) => {
    const { amount, dueOn, id, kind, paidOn } = payment;
    const isLate = paidOn === null && dueOn < today;

    return {
      ...payment,
      amount: Number(amount),
      isLate,
      mayBePaid: paidOn === null && (isLate || kind === "used" || id === next?.id),
    };
  });
}

/**
 * The one answer to when each contract of a customer runs and what's asked for it. Give it all of theirs: where
 * one stops depends on which other takes its place. A network's schools go together. Nothing here is written
 * anywhere, so it's right at any moment, whenever our jobs ran.
 */
export function describeContracts(
  contracts: readonly StoredContract[],
  { calendarOf, now }: { calendarOf: (organizationId: string | null) => Calendar; now: Date },
): Contract[] {
  const standing = new Map(listStanding(contracts).map((one) => [one.contract.id, one]));

  return contracts.map((contract) => {
    const { aiInsideUpTo, createdAt, givenAt, price, subscription, ...row } = contract;
    const own = standing.get(contract.id);
    const { closings, timeZone } = calendarOf(contract.organizationId);
    const closing = closings.find((one) => one.closedAt > (givenAt ?? createdAt));
    const closedAt = closing && closing.closedAt <= now ? closing.closedAt : null;
    const today = getDateInTimeZone({ date: now, timeZone });
    const stopsOn = own?.stopsOn ?? null;

    return {
      ...row,
      aiInsideUpTo: aiInsideUpTo === null ? null : Number(aiInsideUpTo),
      closedAt,
      createdAt,
      givenAt,
      payments: listPayments(contract, { stopsOn, today }),
      plan: subscription?.plan ?? null,
      price: price === null ? null : Number(price),
      stage: getStage(contract, { closedAt, standing: own, today }),
      stopsOn,
      timeZone,
    };
  });
}

const FIRST: readonly ContractStage[] = ["active", "trial", "upcoming", "asked", "ended"];

export function isRunning({ stage }: Pick<Contract, "stage">): boolean {
  return stage === "active" || stage === "trial";
}

export function isAhead(contract: Pick<Contract, "stage">): boolean {
  return isRunning(contract) || contract.stage === "upcoming";
}

/** The one it's on, or else the next to start, what they asked for, and the last one it had. */
export function pickContract<Shown extends Pick<Contract, "stage" | "startsOn">>(
  contracts: readonly Shown[],
): Shown | null {
  const newest = contracts.toSorted((a, b) => Number(b.startsOn) - Number(a.startsOn));

  return (
    FIRST.flatMap((stage) => {
      const those = newest.filter((contract) => contract.stage === stage);
      return stage === "upcoming" ? those.toReversed() : those;
    })[0] ?? null
  );
}

/** What starts after the one that runs. */
export function findNext(contracts: readonly Contract[]): Contract | null {
  return pickContract(contracts.filter(({ stage }) => stage === "upcoming"));
}

export function getStart({
  startsOn,
  timeZone,
}: Pick<Contract, "startsOn" | "timeZone">): Date | null {
  return startsOn && getStartOfLocalDay({ localDate: startsOn, timeZone });
}

/** Whether months of it add anything to what was agreed: their people, or AI that isn't sold apart. */
export function isCounted({ aiInside, price, priceUnit }: Contract): boolean {
  return aiInside !== null || (price !== null && priceUnit === "personMonth");
}

export function getPersonPrice({ price, priceUnit }: Contract): number | null {
  return priceUnit === "personMonth" ? price : null;
}

/**
 * The last days our team can choose for a contract, for the form that offers them and the write that takes one:
 * from today, since what was used was used, until where it stops anyway. One that went on past the last day that
 * was agreed can end on any. Null when it can't end sooner than it does.
 */
export function getLastDays(
  { endedOn, endsOn, stopsOn }: Contract,
  today: Date,
): { from: Date; to: Date | null } | null {
  const ends = [
    ...(endedOn ? [addDays(endedOn, -1)] : []),
    ...(stopsOn ? [stopsOn] : []),
    ...(endsOn && endsOn >= today ? [endsOn] : []),
  ];

  const to = ends.length > 0 ? earliest(...ends) : null;
  return to && to < today ? null : { from: today, to };
}
