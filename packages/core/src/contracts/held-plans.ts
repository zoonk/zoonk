import "server-only";
import { type ContractProduct, type TransactionClient, sql } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Contract, findOwnEnd } from "./contract";
import { CONTRACT_PLANS } from "./contract-terms";
import { type HeldPlan, type PlanFamily } from "./plan-changes";
import { readContracts } from "./read-contracts";

const LOCK_NAMESPACE = 51_876;

/** Until the transaction ends, so of two plans made at the same moment the second sees the first. */
export async function lockPlanDays(
  tx: TransactionClient,
  { headId, product }: { headId: string; product: ContractProduct },
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${`${product}:${headId}`}))::text`,
  );
}

/** Every contract of theirs that was agreed and not taken back. One that's over still has its days. */
export function listHeldContracts(contracts: readonly Contract[]): HeldPlan[] {
  const standing = contracts.filter(({ state }) => state === "agreed");

  return standing.flatMap((contract) => {
    const { coveredIds, organizationId, plan, stage, startsOn, subscriptionId } = contract;

    return organizationId && plan && startsOn && subscriptionId
      ? [
          {
            coveredIds,
            id: subscriptionId,
            isCard: false,
            isUpcoming: stage === "upcoming",
            lastDay: findOwnEnd(contract),
            plan,
            referenceId: organizationId,
            replacedBy: standing.flatMap((other) =>
              other.replacesIds.includes(subscriptionId) && other.startsOn && other.subscriptionId
                ? [{ id: other.subscriptionId, startsOn: other.startsOn }]
                : [],
            ),
            startsOn,
          },
        ]
      : [];
  });
}

type Asked = {
  db: TransactionClient;
  family: PlanFamily & { timeZone: string };
  now: Date;
  product: ContractProduct;
};

/**
 * A card's row isn't a plan until its first payment goes through. It renews until Stripe says it ended, and one
 * that did has nothing to stop.
 */
export async function readHeldCards({ db, family, now, product }: Asked): Promise<HeldPlan[]> {
  const rows = await db.query.subscriptions.findMany({
    where: {
      OR: [
        { status: { isNull: true } },
        { status: { notIn: ["incomplete", "incomplete_expired"] } },
      ],
      periodStart: { isNotNull: true },
      plan: { in: [...CONTRACT_PLANS[product]] },
      provider: { ne: "zoonk" },
      referenceId: { in: [...family.memberIds] },
    },
  });

  const { timeZone } = family;

  return rows.flatMap(({ cancelAt, endedAt, id, periodStart, plan, referenceId }) => {
    const endsAt = endedAt ?? cancelAt;

    return periodStart && (endsAt === null || endsAt > now)
      ? [
          {
            coveredIds: [],
            id,
            isCard: true,
            isUpcoming: false,
            lastDay: endsAt && addDays(getDateInTimeZone({ date: endsAt, timeZone }), -1),
            plan,
            referenceId,
            replacedBy: [],
            startsOn: getDateInTimeZone({ date: periodStart, timeZone }),
          },
        ]
      : [];
  });
}

/** Every plan of theirs, by card or by contract, for whoever makes another one. */
export async function readHeldPlans(asked: Asked): Promise<HeldPlan[]> {
  const { family, ...rest } = asked;

  const [cards, contracts] = await Promise.all([
    readHeldCards(asked),
    readContracts({ ...rest, organizationIds: family.memberIds }),
  ]);

  return [...cards, ...listHeldContracts(contracts)];
}
