import "server-only";
import { type ContractProduct, type Filter, type TransactionClient, db, foundRow } from "@zoonk/db";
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
  db: client = db,
  organizationIds,
  product,
}: {
  db?: TransactionClient;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<HeldPlan[]> {
  const where = {
    plan: { in: [...CONTRACT_PLANS[product]] },
    referenceId: { in: [...organizationIds] },
  } satisfies Filter<"subscriptions">;

  // Every page of a school waits for this, and a contract read with its plan is a trip after it.
  const [rows, contracts] = await Promise.all([
    client.query.subscriptions.findMany({
      ...HELD_PLAN_FIELDS,
      orderBy: { periodStart: "desc" },
      where,
    }),
    client.query.organizationContracts.findMany({
      columns: { coveredIds: true, subscriptionId: true },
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
  db: client,
  holders,
  now,
  product,
}: {
  db?: TransactionClient;
  holders: readonly (Holder & { id: Id })[];
  now: Date;
  product: ContractProduct;
}): Promise<Map<Id, PlanNow>> {
  const organizationIds = holders.flatMap(({ id, lenderId }) => (lenderId ? [id, lenderId] : [id]));

  const plans = await readHeldPlans({
    db: client,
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

/**
 * The trial whose amount somebody on a trial spends: the one they have, also once a card was added to it, or the
 * first of whoever started both.
 */
export async function findSpentTrial({
  isCard,
  organizationId,
  product,
  subscriptionId,
}: {
  isCard: boolean;
  organizationId: string;
  product: ContractProduct;
  /** The plan it has now. */
  subscriptionId: string | null;
}): Promise<string | null> {
  if (!subscriptionId) {
    return null;
  }

  const trial = await db.query.organizationContracts.findFirst({
    columns: { spendsFromId: true, subscriptionId: true },
    orderBy: { startsOn: "desc" },
    where: isCard
      ? { organizationId, price: { isNull: true }, product, subscriptionId: { isNotNull: true } }
      : { subscriptionId },
  });

  return trial?.spendsFromId ?? trial?.subscriptionId ?? subscriptionId;
}

/** How many people a plan is for: what its contract agreed, or whom this month's card payment was for. */
export async function findPlanSize(
  subscriptionId: string,
): Promise<{
  cardMonth: { endsAt: Date; startsAt: Date } | null;
  contentUsd: number | null;
  contractId: string | null;
  students: number;
}> {
  const { contract, periodEnd, periodStart, provider, seats } = foundRow(
    await db.query.subscriptions.findFirst({
      columns: { periodEnd: true, periodStart: true, provider: true, seats: true },
      where: { id: subscriptionId },
      with: { contract: { columns: { contentUsd: true, id: true, people: true } } },
    }),
  );

  return {
    cardMonth:
      provider === "stripe" && periodStart && periodEnd
        ? { endsAt: periodEnd, startsAt: periodStart }
        : null,
    contentUsd: contract?.contentUsd ?? null,
    contractId: contract?.id ?? null,
    students: contract?.people ?? seats ?? 0,
  };
}
