import "server-only";
import { type ContractProduct, type TransactionClient, db } from "@zoonk/db";
import { PAUSES } from "../companies/money/card-pause";
import { CARD_COLUMNS, type Card, type StoredCard, describeCards, isOpen } from "./card";
import { type Contract, isRunning } from "./contract";
import { CONTRACT_PLANS } from "./contract-terms";
import { readContracts, readTimeZones } from "./read-contracts";

export type Plans = {
  /** The oldest first. Of two at once, that's the one that stays. */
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
  heard,
  now,
  organizationIds,
  product,
}: {
  db?: TransactionClient;
  /** A card Stripe just told us of, which isn't saved yet. */
  heard?: StoredCard;
  now: Date;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<Plans> {
  if (organizationIds.length === 0) {
    return { cards: [], contracts: [] };
  }

  const [cards, contracts, zones] = await Promise.all([
    client.query.subscriptions.findMany({
      columns: CARD_COLUMNS,
      orderBy: { id: "asc" },
      where: {
        // Not a plan until its first payment goes through.
        OR: [
          { status: { isNull: true } },
          { status: { notIn: ["incomplete", "incomplete_expired"] } },
        ],
        plan: { in: [...CONTRACT_PLANS[product]] },
        provider: "stripe",
        referenceId: { in: [...organizationIds] },
      },
      with: { brandPeriods: PAUSES },
    }),
    readContracts({ db: client, now, organizationIds, product }),
    readTimeZones(client, { organizationIds, product }),
  ]);

  const all = heard ? [...cards, heard] : cards;
  return { cards: describeCards(all, { contracts, now, timeZoneOf: zones }), contracts };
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
