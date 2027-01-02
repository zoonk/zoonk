import "server-only";
import { readContracts } from "../../contracts/read-contracts";
import { findPlanHolder, readCards } from "../billing/card-rows";
import { type SchoolPlan } from "./school-plan";

/**
 * The trial whose amount somebody on a trial spends: the one they have, also once a card was added to it, or the
 * first of whoever started both.
 */
export async function findSpentTrial({
  now,
  plan: { isCard, signedById, subscriptionId },
}: {
  now: Date;
  plan: Pick<SchoolPlan, "isCard" | "signedById" | "subscriptionId">;
}): Promise<string | null> {
  if (!subscriptionId || !signedById) {
    return null;
  }

  const contracts = await readContracts({ now, organizationIds: [signedById], product: "schools" });

  const trial = contracts.find((contract) =>
    isCard
      ? contract.price === null && contract.subscriptionId !== null
      : contract.subscriptionId === subscriptionId,
  );

  return trial?.spendsFromId ?? trial?.subscriptionId ?? subscriptionId;
}

/** How many people a plan is for: what its contract agreed, or whom this month's card payment was for. */
export async function findPlanSize({
  now,
  subscriptionId,
}: {
  now: Date;
  subscriptionId: string;
}): Promise<{
  cardMonth: { endsAt: Date; startsAt: Date } | null;
  contentUsd: number | null;
  students: number;
}> {
  const organizationIds = [await findPlanHolder(subscriptionId)];

  const [cards, contracts] = await Promise.all([
    readCards({ organizationIds }),
    readContracts({ now, organizationIds, product: "schools" }),
  ]);

  const card = cards.find(({ id }) => id === subscriptionId);

  if (card) {
    const { periodEnd, periodStart, seats } = card;

    return {
      cardMonth: periodStart && periodEnd ? { endsAt: periodEnd, startsAt: periodStart } : null,
      contentUsd: null,
      students: seats ?? 0,
    };
  }

  const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

  return {
    cardMonth: null,
    contentUsd: contract?.contentUsd ?? null,
    students: contract?.people ?? 0,
  };
}
