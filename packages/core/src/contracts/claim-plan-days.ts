import "server-only";
import { type ContractProduct, type TransactionClient } from "@zoonk/db";
import { readHeldPlans } from "./find-plans";
import { type HeldPlan } from "./plan-days";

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

export function findPlansOnDays({
  asked,
  family,
  plans,
}: {
  asked: Coverage & Days;
  family: PlanFamily;
  plans: readonly HeldPlan[];
}): HeldPlan[] {
  const covered = new Set(listCovered(asked, family));

  return plans.filter(
    (plan) => shareDays(asked, plan) && listCovered(plan, family).some((id) => covered.has(id)),
  );
}

/** Held until the transaction ends, so nobody makes a plan for this family meanwhile. */
export async function lockPlanDays(
  tx: Pick<TransactionClient, "$queryRaw">,
  { headId, product }: { headId: string; product: ContractProduct },
): Promise<void> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${`${product}:${headId}`}))::text`;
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
