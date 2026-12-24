import "server-only";
import { type ContractProduct, type TransactionClient, prisma } from "@zoonk/db";
import { CONTRACT_PLANS } from "./contract-terms";
import { HELD_PLAN_FIELDS, type HeldPlan, isHeldAt, toHeldPlan } from "./plan-days";

/** `lenderId` is who may lend it a plan, such as a school's network. */
type Holder = { id: string; lenderId: string | null };

export type PlanNow = {
  /** The one it has now. */
  current: HeldPlan | null;
  /** The one that ended last, when it has none now. */
  last: HeldPlan | null;
  /** The first of those agreed for later. */
  next: HeldPlan | null;
};

export const NO_PLANS: PlanNow = { current: null, last: null, next: null };

export async function readHeldPlans({
  db = prisma,
  organizationIds,
  product,
}: {
  db?: Pick<TransactionClient, "organizationContract" | "subscription">;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<HeldPlan[]> {
  const where = {
    plan: { in: [...CONTRACT_PLANS[product]] },
    referenceId: { in: [...organizationIds] },
  };

  // Every page of a school waits for this, and a contract read with its plan is a trip after it.
  const [rows, contracts] = await Promise.all([
    db.subscription.findMany({ orderBy: { periodStart: "desc" }, select: HELD_PLAN_FIELDS, where }),
    db.organizationContract.findMany({
      select: { coveredIds: true, subscriptionId: true },
      where: { subscription: where },
    }),
  ]);

  return rows
    .map((row) =>
      toHeldPlan({
        ...row,
        contract: contracts.find(({ subscriptionId }) => subscriptionId === row.id) ?? null,
      }),
    )
    .filter((plan) => plan !== null);
}

function reaches(plan: HeldPlan, { id, lenderId }: Holder): boolean {
  return (
    plan.referenceId === id ||
    (plan.referenceId === lenderId &&
      (plan.coveredIds.length === 0 || plan.coveredIds.includes(id)))
  );
}

function pickNow(plans: readonly HeldPlan[], now: Date): PlanNow {
  const current = plans.find((plan) => isHeldAt(plan, now)) ?? null;

  const over = plans
    .filter(({ endsAt, startsAt }) => endsAt !== null && startsAt < endsAt && endsAt <= now)
    .toSorted((a, b) => Number(b.endsAt) - Number(a.endsAt));

  const [next] = plans
    .filter(({ endsAt, startsAt }) => startsAt > now && (endsAt === null || startsAt < endsAt))
    .toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));

  return { current, last: current ? null : (over[0] ?? null), next: next ?? null };
}

/**
 * The one question that decides what's open: does it have a plan of this product now, its own or lent, given
 * by our team or paid by card? How it's paid, or whether it was, is never asked.
 */
export async function findPlans<Id extends string>({
  db,
  holders,
  now,
  product,
}: {
  db?: Pick<TransactionClient, "organizationContract" | "subscription">;
  holders: readonly (Holder & { id: Id })[];
  now: Date;
  product: ContractProduct;
}): Promise<Map<Id, PlanNow>> {
  const organizationIds = holders.flatMap(({ id, lenderId }) => (lenderId ? [id, lenderId] : [id]));

  const plans = await readHeldPlans({
    db,
    organizationIds: [...new Set(organizationIds)],
    product,
  });

  return new Map(
    holders.map((holder) => {
      const own = plans.filter((plan) => reaches(plan, holder));
      // Its own comes first, in case it joined a network that lends one too.
      const sorted = own.toSorted(
        (a, b) => Number(b.referenceId === holder.id) - Number(a.referenceId === holder.id),
      );

      return [holder.id, pickNow(sorted, now)];
    }),
  );
}

export async function findPlan({
  holder,
  ...asked
}: {
  holder: Holder;
  now: Date;
  product: ContractProduct;
}): Promise<PlanNow> {
  const plans = await findPlans({ holders: [holder], ...asked });
  return plans.get(holder.id) ?? NO_PLANS;
}

/** The trial somebody signed for before they added a card. */
export async function findOwnTrial(
  organizationId: string,
  product: ContractProduct,
): Promise<string | null> {
  const trial = await prisma.organizationContract.findFirst({
    orderBy: { startsOn: "desc" },
    select: { subscriptionId: true },
    where: { organizationId, price: null, product, subscriptionId: { not: null } },
  });

  return trial?.subscriptionId ?? null;
}

/** How many people a plan is for: what its contract agreed, or what its card's bill counted. */
export async function findPlanSize(
  subscriptionId: string,
): Promise<{ contentUsd: number | null; contractId: string | null; students: number }> {
  const { contract, seats } = await prisma.subscription.findUniqueOrThrow({
    select: { contract: { select: { contentUsd: true, id: true, people: true } }, seats: true },
    where: { id: subscriptionId },
  });

  return {
    contentUsd: contract?.contentUsd ?? null,
    contractId: contract?.id ?? null,
    students: contract?.people ?? seats ?? 0,
  };
}
