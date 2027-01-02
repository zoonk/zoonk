import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { addStripePauses } from "../../companies/money/card-pause";
import { lockBill } from "./_utils/lock-bill";
import type Stripe from "stripe";

const PAUSED = "customer.subscription.paused";
const RESUMED = "customer.subscription.resumed";

const EVENTS_READ = 1000;

const getCard = ({ data: { object } }: Stripe.Event) =>
  object.object === "subscription" ? object.id : null;

/** From the oldest event to the newest. One nobody resumed goes on. */
function listPauses(events: readonly Stripe.Event[]): { from: Date; to: Date | null }[] {
  return events.flatMap(({ created, type }, index) => {
    const next = events[index + 1];

    return type === PAUSED
      ? [{ from: toDate(created), to: next ? toDate(next.created) : null }]
      : [];
  });
}

/**
 * Stripe has the moment of each time our team paused a card there, and we only the ones we heard, when we heard them.
 * It keeps them for 30 days, less than a long month, so our hourly job asks for every company's at once, and each
 * month of a card asks again for its own before it's billed for good.
 */
export async function hearPauses(card?: string): Promise<void> {
  const events = await stripeClient.events
    .list({ types: [PAUSED, RESUMED] })
    .autoPagingToArray({ limit: EVENTS_READ });

  const byCard = Map.groupBy(events.toReversed(), (event) => getCard(event));

  const months = await db.query.brandPeriods.findMany({
    columns: { organizationId: true, subscriptionId: true },
    where: {
      closedAt: { isNull: true },
      organization: { kind: "teams" },
      subscription: {
        provider: "stripe",
        stripeSubscriptionId: {
          in: card ? [card] : [...byCard.keys()].filter((id) => id !== null),
        },
      },
    },
    with: { subscription: { columns: { stripeSubscriptionId: true } } },
  });

  const cards = Map.groupBy(months, ({ subscriptionId }) => subscriptionId);

  await inTurn(cards, async ([subscriptionId, [month]]) => {
    const { organizationId, subscription } = foundRow(month);
    const id = foundRow(subscription.stripeSubscriptionId);
    const pauses = listPauses(byCard.get(id) ?? []);

    if (pauses.length > 0) {
      await db.transaction(async (tx) => {
        await lockBill(tx, organizationId);
        await addStripePauses(tx, { now: new Date(), pauses, subscriptionId });
      });
    }
  });
}
