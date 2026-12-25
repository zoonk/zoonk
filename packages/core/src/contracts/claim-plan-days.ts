import "server-only";
import { type ContractProduct, type TransactionClient, sql } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { readHeldPlans } from "./find-plans";
import { type HeldPlan, toMoments } from "./plan-days";

const LOCK_NAMESPACE = 51_876;

/** Everyone whose plans could cover the same place: a company alone, or a network and its schools. */
export type PlanFamily = {
  /** The company, the network, or a school that's in none. */
  headId: string;
  memberIds: readonly string[];
};

type Days = { endsAt: Date | null; startsAt: Date };
type Coverage = Pick<HeldPlan, "coveredIds" | "referenceId">;

/** Everyone a plan reaches: the ones picked, all of a network's, or only whoever has it. */
export function listCovered(
  { coveredIds, referenceId }: Coverage,
  family: PlanFamily,
): readonly string[] {
  if (coveredIds.length > 0) {
    return coveredIds;
  }

  return referenceId === family.headId ? family.memberIds : [referenceId];
}

function shareDays(a: Days, b: Days): boolean {
  return (
    (a.endsAt === null || b.startsAt < a.endsAt) &&
    (b.endsAt === null || a.startsAt < b.endsAt) &&
    (b.endsAt === null || b.startsAt < b.endsAt)
  );
}

export function findPlansOnDays<Plan extends Coverage & Days>({
  asked,
  family,
  plans,
}: {
  asked: Coverage & Days;
  family: PlanFamily;
  plans: readonly Plan[];
}): Plan[] {
  const covered = new Set(listCovered(asked, family));

  return plans.filter(
    (plan) => shareDays(asked, plan) && listCovered(plan, family).some((id) => covered.has(id)),
  );
}

/** Held until the transaction ends, so nobody makes a plan for this family meanwhile. */
export async function lockPlanDays(
  tx: TransactionClient,
  { headId, product }: { headId: string; product: ContractProduct },
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${`${product}:${headId}`}))::text`,
  );
}

/**
 * The plans already on these days for anyone the new one covers. Whoever makes a plan, by hand or from a card,
 * asks here first in the transaction that writes it. The lock lasts until it ends, so of two at the same
 * moment the second sees the first.
 */
export async function claimPlanDays({
  asked,
  family,
  product,
  tx,
}: {
  asked: Coverage & Days;
  family: PlanFamily;
  product: ContractProduct;
  tx: TransactionClient;
}): Promise<HeldPlan[]> {
  await lockPlanDays(tx, { headId: family.headId, product });
  const plans = await readHeldPlans({ db: tx, organizationIds: family.memberIds, product });
  return findPlansOnDays({ asked, family, plans });
}

/** Whether somebody else signed that one, for more places than this covers. */
export function leavesOthers({
  asked,
  family,
  plan,
}: {
  asked: Coverage;
  family: PlanFamily;
  plan: Coverage;
}): boolean {
  const covered = new Set(listCovered(asked, family));

  return (
    plan.referenceId !== asked.referenceId &&
    listCovered(plan, family).some((id) => !covered.has(id))
  );
}

/**
 * The ones agreed for these days that another already took the place of. If that one is taken back before it
 * starts, they'd go on into this one's days.
 */
export async function findCutOnDays({
  asked,
  family,
  product,
  tx,
}: {
  asked: Coverage & Days;
  family: PlanFamily & { timeZone: string };
  product: ContractProduct;
  tx: TransactionClient;
}): Promise<{ id: string }[]> {
  const rows = await tx.query.organizationContracts.findMany({
    columns: {
      agreedEndsOn: true,
      coveredIds: true,
      organizationId: true,
      startsOn: true,
      subscriptionId: true,
    },
    where: {
      agreedEndsOn: { isNotNull: true },
      organizationId: { in: [...family.memberIds] },
      product,
    },
  });

  const plans = rows.flatMap(
    ({ agreedEndsOn, coveredIds, organizationId, startsOn, subscriptionId }) =>
      agreedEndsOn && organizationId && startsOn && subscriptionId
        ? [
            {
              ...toMoments({
                endsOn: toIsoDay(agreedEndsOn),
                startsOn: toIsoDay(startsOn),
                timeZone: family.timeZone,
              }),
              coveredIds,
              id: subscriptionId,
              referenceId: organizationId,
            },
          ]
        : [],
  );

  return findPlansOnDays({ asked, family, plans }).filter(
    (plan) => !leavesOthers({ asked, family, plan }),
  );
}
