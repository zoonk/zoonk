import "server-only";
import { type ContractProduct, type TransactionClient, sql } from "@zoonk/db";
import { hasDay } from "./card";
import { type Contract, findOwnEnd } from "./contract";
import { type HeldPlan, type PlanFamily } from "./plan-changes";
import { type Plans, readPlans } from "./read-plans";

const LOCK_NAMESPACE = 51_876;
const LONG_AGO = new Date(0);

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
function listHeldContracts(contracts: readonly Contract[]): HeldPlan[] {
  const standing = contracts.filter(({ state }) => state === "agreed");

  return standing.flatMap((contract) => {
    const { coveredIds, organizationId, plan, stage, startsOn, stopsOn, subscriptionId } = contract;

    if (!organizationId || !plan || !startsOn || !subscriptionId) {
      return [];
    }

    const replacedBy = standing.flatMap((other) =>
      other.replacesIds.includes(subscriptionId) && other.startsOn && other.subscriptionId
        ? [{ id: other.subscriptionId, startsOn: other.startsOn }]
        : [],
    );

    return [
      {
        coveredIds,
        id: subscriptionId,
        isCard: false,
        isUpcoming: stage === "upcoming",
        // One that only a contract of somebody outside this family replaced stays over.
        lastDay: replacedBy.length > 0 ? findOwnEnd(contract) : stopsOn,
        plan,
        referenceId: organizationId,
        replacedBy,
        startsOn,
      },
    ];
  });
}

/** Every plan of theirs that has days, or had them. One paid while a contract ran never did. */
export function listHeldPlans({ cards, contracts }: Plans): HeldPlan[] {
  const agreed = listHeldContracts(contracts);

  const held = cards
    .filter((card) => hasDay(card))
    .map(({ id, lastDay, periodStart, plan, referenceId, startsOn }): HeldPlan => ({
      coveredIds: [],
      id,
      isCard: true,
      isUpcoming: false,
      lastDay,
      plan,
      referenceId,
      replacedBy: agreed.filter(
        (contract) =>
          contract.referenceId === referenceId && (!startsOn || contract.startsOn > startsOn),
      ),
      startsOn: startsOn ?? periodStart ?? LONG_AGO,
    }));

  return [...held, ...agreed];
}

/** Every plan of theirs, by card or by contract, for whoever makes another one. */
export async function readHeldPlans({
  family: { memberIds },
  ...asked
}: {
  db: TransactionClient;
  family: PlanFamily;
  now: Date;
  product: ContractProduct;
}): Promise<HeldPlan[]> {
  return listHeldPlans(await readPlans({ ...asked, organizationIds: memberIds }));
}
