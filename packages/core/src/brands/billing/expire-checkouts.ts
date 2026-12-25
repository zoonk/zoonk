import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getStart, isRunning } from "../../contracts/contract";
import { readCalendars, readContracts } from "../../contracts/read-contracts";
import { expireCheckout, isCustomerGone } from "./_utils/ask-stripe-once";
import type Stripe from "stripe";

/** Stripe expires a page by itself in a day, and our job can miss some hours of it. */
const PAGE_LIVES_MS = 2 * MS_PER_DAY;

/** Each moment lately that ended every page open then: the company closed, a contract began, or one runs now. */
async function listEndings(organizationId: string, now: Date): Promise<Date[]> {
  const asked = { organizationIds: [organizationId], product: "teams" as const };

  const [calendarOf, contracts] = await Promise.all([
    readCalendars(db, asked),
    readContracts({ ...asked, now }),
  ]);

  return [
    ...calendarOf(organizationId).closings.map(({ closedAt }) => closedAt),
    ...(contracts.some((contract) => isRunning(contract)) ? [now] : []),
    ...contracts
      .filter(({ state }) => state === "agreed")
      .flatMap((contract) => getStart(contract) ?? []),
  ].filter((moment) => moment <= now && now.getTime() - moment.getTime() < PAGE_LIVES_MS);
}

/** Whether something ended this page since it was opened, though it can still say that it's open. */
export async function isPageOver(
  { created }: Stripe.Checkout.Session,
  organizationId: string,
): Promise<boolean> {
  const endings = await listEndings(organizationId, new Date());
  return endings.some((moment) => toDate(created) <= moment);
}

/**
 * What ends or starts a plan ends the payment page left open before it. It's owed until Stripe says the page is over,
 * however often the company opened again since. Our days cancel a card paid on one anyway, so this only spares its
 * owner from paying for nothing.
 */
export async function expireCheckouts({
  customer,
  organizationId,
}: {
  customer: string;
  organizationId: string;
}): Promise<void> {
  const endings = await listEndings(organizationId, new Date());

  if (endings.length === 0 || (await isCustomerGone(customer))) {
    return;
  }

  const { data } = await stripeClient.checkout.sessions.list({ customer, status: "open" });
  const over = data.filter(({ created }) => endings.some((moment) => toDate(created) <= moment));
  await Promise.all(over.map(({ id }) => expireCheckout(id)));
}
