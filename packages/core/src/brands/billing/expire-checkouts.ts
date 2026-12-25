import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getStart, isRunning } from "../../contracts/contract";
import { readContracts } from "../../contracts/read-contracts";
import { listTeamsBillSettings } from "../../teams/money/_utils/teams-bill-settings";
import { expireCheckout, isCustomerGone } from "./_utils/ask-stripe-once";

/** Stripe expires a page by itself in a day, and our job can miss some hours of it. */
const PAGE_LIVES_MS = 2 * MS_PER_DAY;

/** When a card stopped being for sale: the company closed, or a contract began. */
async function findNotForSaleSince(organizationId: string, now: Date): Promise<Date | null> {
  const organizationIds = [organizationId];

  const [[company], contracts] = await Promise.all([
    listTeamsBillSettings(db, organizationIds),
    readContracts({ now, organizationIds, product: "teams" }),
  ]);

  const running = contracts.find((contract) => isRunning(contract));
  return company?.closedAt ?? (running ? getStart(running) : null);
}

/**
 * What ends or starts a plan ends the payment page left open before it. Our days cancel a card paid on one anyway, so
 * this only spares its owner from paying for nothing.
 */
export async function expireCheckouts({
  customer,
  organizationId,
}: {
  customer: string;
  organizationId: string;
}): Promise<void> {
  const now = new Date();
  const since = await findNotForSaleSince(organizationId, now);

  if (
    !since ||
    now.getTime() - since.getTime() > PAGE_LIVES_MS ||
    (await isCustomerGone(customer))
  ) {
    return;
  }

  const { data } = await stripeClient.checkout.sessions.list({ customer, status: "open" });
  await Promise.all(data.map(({ id }) => expireCheckout(id)));
}
