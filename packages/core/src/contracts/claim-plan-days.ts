import "server-only";
import { type ContractProduct, type TransactionClient, sql } from "@zoonk/db";
import { readHeldPlans } from "./find-plans";
import { type HeldPlan, type PlanFamily, coverTheSame } from "./plan-days";

const LOCK_NAMESPACE = 51_876;

type Days = { endsAt: Date | null; startsAt: Date };
type Coverage = Pick<HeldPlan, "coveredIds" | "referenceId">;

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
  return plans.filter((plan) => shareDays(asked, plan) && coverTheSame(asked, plan, family));
}

/** Until the transaction ends, so of two plans made at the same moment the second sees the first. */
export async function lockPlanDays(
  tx: TransactionClient,
  { headId, product }: { headId: string; product: ContractProduct },
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${`${product}:${headId}`}))::text`,
  );
}

/** Whoever makes a plan, by hand or from a card, asks here first in the transaction that writes it. */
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
  const plans = await readHeldPlans({ db: tx, family, product });
  return findPlansOnDays({ asked, family, plans });
}
