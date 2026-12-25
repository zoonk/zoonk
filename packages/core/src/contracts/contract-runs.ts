import { type OrganizationContract, type Subscription } from "@zoonk/db";
import { addDays, earliest } from "@zoonk/utils/calendar-day";

/** `endsAt` is the first moment without it, and null while nothing ends it. */
export type ContractRun = { endsAt: Date | null; id: string; startsAt: Date };

export type AgreedRun = {
  /** Its plan's, which the database makes in the order our team agreed on them. */
  id: string;
  startsAt: Date;
  /** Our team ended it here. Null while it goes on, past the last day that was agreed too. */
  stopsAt: Date | null;
  /** The first moment after the last day that was agreed. */
  untilAt: Date | null;
};

type Meets<Plan> = (a: Plan, b: Plan) => boolean;

/**
 * Which plans of one customer really run and when, the oldest first: what's open, what a page shows and what's
 * charged all ask here, so they can't disagree.
 *
 * The one agreed on last decides. From its first day it takes the place of what runs then, and of what was to
 * start among its days. Nothing is written for that before it begins (`settleContracts`), so taking it back
 * leaves the others as they were agreed. One that ends brings nothing back. One taken back before its first day
 * never ran. `meets` is for a customer with several places, whose plans cover some of them.
 */
export function listRuns<Plan extends AgreedRun>(
  plans: readonly Plan[],
  meets: Meets<Plan> = () => true,
): (ContractRun & { plan: Plan })[] {
  const newestFirst = plans
    .filter(({ startsAt, untilAt }) => untilAt === null || untilAt > startsAt)
    .toSorted((a, b) => b.id.localeCompare(a.id));

  const kept: Plan[] = [];

  for (const plan of newestFirst) {
    if (!kept.some((newer) => replaces(newer, plan, meets))) {
      kept.push(plan);
    }
  }

  kept.sort((a, b) => Number(a.startsAt) - Number(b.startsAt));

  return kept.map((plan, index) => {
    const next = kept.slice(index + 1).find((other) => meets(plan, other));
    const ends = [plan.stopsAt, next?.startsAt].filter((end) => end instanceof Date);

    return {
      endsAt: ends.length > 0 ? earliest(...ends) : null,
      id: plan.id,
      plan,
      startsAt: plan.startsAt,
    };
  });
}

/** Whether `newer` was agreed on for days that hold the other's first one, so that one never starts. */
function replaces<Plan extends AgreedRun>(newer: Plan, older: Plan, meets: Meets<Plan>): boolean {
  return (
    newer.startsAt <= older.startsAt &&
    (newer.untilAt === null || older.startsAt < newer.untilAt) &&
    meets(newer, older)
  );
}

type StoredPlan = Pick<Subscription, "canceledAt" | "endedAt" | "id" | "periodEnd" | "periodStart">;

export const CONTRACT_RUN_FIELDS = {
  columns: { canceledAt: true, endedAt: true, id: true, periodEnd: true, periodStart: true },
} as const;

export function toAgreedRun({
  canceledAt,
  endedAt,
  id,
  periodEnd,
  periodStart,
}: StoredPlan): AgreedRun | null {
  return (
    periodStart && {
      id,
      startsAt: periodStart,
      stopsAt: endedAt ?? (canceledAt && periodEnd),
      untilAt: periodEnd,
    }
  );
}

export function listContractRuns(plans: readonly StoredPlan[]): ContractRun[] {
  return listRuns(plans.map((plan) => toAgreedRun(plan)).filter((plan) => plan !== null));
}

type StoredContract = Pick<
  OrganizationContract,
  "coveredIds" | "endedWhy" | "endsOn" | "startsOn" | "state" | "subscriptionId"
>;

/** Without a place named, it's for all of them. */
function shareAPlace(a: Pick<StoredContract, "coveredIds">, b: Pick<StoredContract, "coveredIds">) {
  return (
    a.coveredIds.length === 0 ||
    b.coveredIds.length === 0 ||
    a.coveredIds.some((id) => b.coveredIds.includes(id))
  );
}

/** The same by whole days, for a page that has the contracts and not their plans. `endsAt` is the day after. */
export function listContractDays<Contract extends StoredContract>(
  contracts: readonly Contract[],
): (ContractRun & { contract: Contract })[] {
  const agreed = contracts.flatMap((contract) => {
    const { endedWhy, endsOn, startsOn, state, subscriptionId } = contract;

    if (state !== "agreed" || !startsOn || !endsOn || !subscriptionId) {
      return [];
    }

    const untilAt = addDays(endsOn, 1);

    return [
      {
        contract,
        id: subscriptionId,
        startsAt: startsOn,
        stopsAt: endedWhy ? untilAt : null,
        untilAt,
      },
    ];
  });

  return listRuns(agreed, (a, b) => shareAPlace(a.contract, b.contract)).map(
    ({ plan, ...run }) => ({ ...run, contract: plan.contract }),
  );
}

export function isRunningAt({ endsAt, startsAt }: ContractRun, now: Date): boolean {
  return startsAt <= now && (endsAt === null || endsAt > now);
}

/** The one running now, or else the first that's still to start. */
export function findRunAhead<Run extends ContractRun>(runs: readonly Run[], now: Date): Run | null {
  return runs.find(({ endsAt }) => endsAt === null || endsAt > now) ?? null;
}
