import "server-only";
import { type ContractProduct, type TransactionClient, db } from "@zoonk/db";
import { CARD_MONTHS } from "../companies/money/card-pause";
import { CARD_COLUMNS, type Card, describeCards, isOpen } from "./card";
import { type Contract, isRunning } from "./contract";
import { CONTRACT_PLANS } from "./contract-terms";
import { readCalendars, readContracts } from "./read-contracts";

export type Plans = {
  /** The first that worked comes first. Of two at once, that's the one that stays. */
  cards: Card[];
  /** The newest first. */
  contracts: Contract[];
};

/**
 * Every plan these customers ever had, by card and by contract, each with its first day, its last one and whether
 * it's over. Access, bills, limits, our Admin and what's canceled in Stripe all ask here, so none can say something
 * else. Schools' plans by card have a read of their own.
 */
export async function readPlans({
  db: client = db,
  now,
  organizationIds,
  product,
}: {
  db?: TransactionClient;
  now: Date;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<Plans> {
  if (organizationIds.length === 0) {
    return { cards: [], contracts: [] };
  }

  const [cards, contracts, calendarOf] = await Promise.all([
    client.query.subscriptions.findMany({
      columns: CARD_COLUMNS,
      where: {
        // Not a plan until its first payment goes through, and one that never did has no day.
        OR: [
          { status: { isNull: true } },
          { status: { notIn: ["incomplete", "incomplete_expired"] } },
        ],
        plan: { in: [...CONTRACT_PLANS[product]] },
        provider: "stripe",
        referenceId: { in: [...organizationIds] },
      },
      with: { brandPeriods: CARD_MONTHS },
    }),
    readContracts({ db: client, now, organizationIds, product }),
    readCalendars(client, { organizationIds, product }),
  ]);

  return { cards: describeCards(cards, { calendarOf, contracts, now }), contracts };
}

export type PlanNow =
  | { card: Card; contract: null }
  | { card: null; contract: Contract }
  | { card: null; contract: null };

/** What gives them everything now. */
export function findPlanNow({ cards, contracts }: Plans, now: Date): PlanNow {
  const contract = contracts.find((one) => isRunning(one));

  if (contract) {
    return { card: null, contract };
  }

  return { card: cards.find((card) => isOpen(card, now)) ?? null, contract: null };
}
