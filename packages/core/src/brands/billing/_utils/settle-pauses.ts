import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db } from "@zoonk/db";
import { addStripePauses } from "../../../companies/money/card-pause";
import { lockBill } from "./lock-bill";
import type Stripe from "stripe";

const PAUSED = "customer.subscription.paused";
const RESUMED = "customer.subscription.resumed";

const EVENTS_READ = 1000;

/** Each time our team paused it in Stripe since then. The last one goes on when nothing resumed it before it ended. */
async function listPauses(
  { ended_at: endedAt, id, status }: Stripe.Subscription,
  since: Date,
): Promise<{ from: Date; to: Date | null }[]> {
  const events = await stripeClient.events
    .list({ created: { gte: Math.floor(since.getTime() / 1000) }, types: [PAUSED, RESUMED] })
    .autoPagingToArray({ limit: EVENTS_READ });

  const own = events
    .filter(({ data: { object } }) => "id" in object && object.id === id)
    .toReversed();

  const isPaused = endedAt !== null || status === "paused";

  return own.flatMap(({ created, type }, index) => {
    const next = own[index + 1];

    return type === PAUSED && (next || isPaused)
      ? [{ from: toDate(created), to: next ? toDate(next.created) : null }]
      : [];
  });
}

/**
 * Before a month of a card is billed for good, whatever ended it: Stripe has the moment of each pause, and we only the
 * ones we heard, when we heard them. It keeps them for 30 days.
 */
export async function settlePauses({
  organizationId,
  since,
  subscription,
  subscriptionId,
}: {
  organizationId: string;
  since: Date;
  subscription: Stripe.Subscription;
  subscriptionId: string;
}): Promise<void> {
  const pauses = await listPauses(subscription, since);

  if (pauses.length > 0) {
    await db.transaction(async (tx) => {
      await lockBill(tx, organizationId);
      await addStripePauses(tx, { now: new Date(), pauses, subscriptionId });
    });
  }
}

/** News of a pause can come days late, once it's over: Stripe says so in what changed. */
export function isAboutPause({ data: { object, previous_attributes: before } }: Stripe.Event) {
  const wasPaused = before !== undefined && "status" in before && before.status === "paused";
  return object.object === "subscription" && (object.status === "paused" || wasPaused);
}

/** As soon as Stripe tells us, so a page has them before the bill does. */
export async function hearPauses(stripeSubscriptionId: string): Promise<void> {
  const month = await db.query.brandPeriods.findFirst({
    columns: { organizationId: true, startsAt: true, subscriptionId: true },
    orderBy: { startsAt: "asc" },
    where: {
      closedAt: { isNull: true },
      organization: { kind: "teams" },
      subscription: { provider: "stripe", stripeSubscriptionId },
    },
  });

  if (month) {
    await settlePauses({
      organizationId: month.organizationId,
      since: month.startsAt,
      subscription: await stripeClient.subscriptions.retrieve(stripeSubscriptionId),
      subscriptionId: month.subscriptionId,
    });
  }
}
