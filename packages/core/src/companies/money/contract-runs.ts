import { type Subscription } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";

type StoredPlan = Pick<Subscription, "canceledAt" | "endedAt" | "id" | "periodEnd" | "periodStart">;

export const CONTRACT_RUN_FIELDS = {
  canceledAt: true,
  endedAt: true,
  id: true,
  periodEnd: true,
  periodStart: true,
} as const satisfies Record<keyof StoredPlan, true>;

/** `endsAt` is the first moment without it, and null while nothing ends it. */
export type ContractRun = { endsAt: Date | null; id: string; startsAt: Date };

/**
 * When each contract of one customer really runs, the oldest first: what's open, what a page shows and what's
 * charged all ask here, so they can't disagree. One goes on past its last day until our team ends it, which
 * writes `canceledAt`, or until the next one starts, and it never comes back after that. One taken back before
 * its first day never ran, so it ends nothing.
 */
export function listContractRuns(contracts: readonly StoredPlan[]): ContractRun[] {
  const begun = contracts
    .flatMap((plan) =>
      plan.periodStart && (!plan.periodEnd || plan.periodEnd > plan.periodStart)
        ? [{ ...plan, startsAt: plan.periodStart }]
        : [],
    )
    .toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt) || a.id.localeCompare(b.id));

  return begun.map(({ canceledAt, endedAt, id, periodEnd, startsAt }, index) => {
    const ends = [endedAt, canceledAt && periodEnd, begun[index + 1]?.startsAt].filter(
      (end) => end instanceof Date,
    );

    return { endsAt: ends.length > 0 ? earliest(...ends) : null, id, startsAt };
  });
}

export function isRunningAt({ endsAt, startsAt }: ContractRun, now: Date): boolean {
  return startsAt <= now && (endsAt === null || endsAt > now);
}

/** The one running now, or else the first that's still to start. */
export function findRunAhead(runs: readonly ContractRun[], now: Date): ContractRun | null {
  return runs.find(({ endsAt }) => endsAt === null || endsAt > now) ?? null;
}
