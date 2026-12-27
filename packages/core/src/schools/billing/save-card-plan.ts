import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { extractPrice } from "@zoonk/auth/stripe/prices";
import { getLatestInvoice, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import {
  type Subscription,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sameAs,
  tables,
} from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { reportFailure } from "@zoonk/utils/logger";
import { lockPlan } from "../../brands/billing/_utils/lock-bill";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { type HeldPlan, isNeverPaid } from "../../contracts/plan-days";
import { findSigner } from "../staff/give-school-plan";
import { type CardPlan, readCardPlan } from "./card-plan";
import type Stripe from "stripe";

/** Stripe is read inside the write, so it gets longer than a query alone. */
const READ_STRIPE = { timeoutMs: 30_000 };

export function getId(object: string | { id: string } | null | undefined): string | null {
  return typeof object === "string" ? object : (object?.id ?? null);
}

/** The one line a school's subscription has: its students. */
export function getItem(subscription: Stripe.Subscription): Stripe.SubscriptionItem {
  const [item] = subscription.items.data;

  if (!item) {
    throw new Error(`Subscription ${subscription.id} has no items`);
  }

  return item;
}

/** What it pays for a student, in the currency it subscribed in, until our team moves it to another price. */
export function getStudentPrice(subscription: Stripe.Subscription): {
  currency: string;
  perStudent: number;
} {
  const { currency } = subscription;
  const price = extractPrice(getItem(subscription).price, currency);

  if (price?.currency !== currency) {
    throw new Error(`Subscription ${subscription.id} has no price in ${currency}`);
  }

  return { currency, perStudent: price.amount };
}

function toRow(subscription: Stripe.Subscription, plan: CardPlan) {
  const { current_period_end: end, current_period_start: start } = getItem(subscription);

  return {
    billingInterval: "month",
    cancelAt: subscription.cancel_at ? toDate(subscription.cancel_at) : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    canceledAt: subscription.canceled_at ? toDate(subscription.canceled_at) : null,
    endedAt: subscription.ended_at ? toDate(subscription.ended_at) : null,
    periodEnd: toDate(end),
    periodStart: toDate(start),
    plan: plan.plan,
    status: subscription.status,
    stripeCustomerId: getId(subscription.customer),
  };
}

/** Its last invoice is this month's, or lessons added to a month that was paid. */
export function isMonthPaid(subscription: Stripe.Subscription): boolean {
  return getLatestInvoice(subscription)?.status === "paid";
}

/**
 * The students this month's bill was paid for, and none until it is. Null for a card that never paid a month, trial
 * or not. The count for the next bill is made before this month ends, and nobody has paid for it yet.
 */
function countPaid({
  known,
  plan,
  subscription,
}: {
  known: Pick<Subscription, "periodStart" | "seats"> | undefined;
  plan: CardPlan;
  subscription: Stripe.Subscription;
}): number | null {
  if (subscription.status === "trialing") {
    return null;
  }

  const start = toDate(getItem(subscription).current_period_start);

  if (known?.seats && known.periodStart?.getTime() === start.getTime()) {
    return known.seats;
  }

  if (isMonthPaid(subscription)) {
    return plan.students;
  }

  return typeof known?.seats === "number" ? 0 : null;
}

/** Why a trial ended early, which takes no day from it. */
export const PAYS_BY_CARD = "Pays by card";

/** Paying ends a trial that costs nothing, on the same moment the paid plan starts. */
async function endTrials({
  now,
  plans,
  timeZone,
  tx,
}: {
  now: Date;
  plans: readonly HeldPlan[];
  timeZone: string;
  tx: TransactionClient;
}): Promise<void> {
  const ids = plans.map(({ id }) => id);

  await tx
    .update(tables.subscriptions)
    .set({ periodEnd: now })
    .where(matching.subscriptions({ id: { in: [...ids] } }));

  await tx
    .update(tables.organizationContracts)
    .set({
      endedAt: now,
      endedWhy: PAYS_BY_CARD,
      endsOn: parseIsoDay(getIsoDay({ now, timeZone })),
    })
    .where(matching.organizationContracts({ subscriptionId: { in: [...ids] } }));
}

/**
 * Every day from this one on, once its trials are out of the way: a card renews until it's stopped. `ownId` is
 * a plan that has some of them already.
 */
async function claimDays({
  ownId = null,
  schoolId,
  startsAt,
  tx,
}: {
  ownId?: string | null;
  schoolId: string;
  startsAt: Date;
  tx: TransactionClient;
}): Promise<"free" | "taken"> {
  const family = await findSigner(schoolId, tx);

  if (!family) {
    return "taken";
  }

  const onDays = await claimPlanDays({
    asked: { coveredIds: [], endsAt: null, referenceId: schoolId, startsAt },
    family,
    product: "schools",
    tx,
  });

  const plans = onDays.filter(({ id }) => id !== ownId);

  const isOwnTrial = (plan: HeldPlan) =>
    plan.isTrial && plan.provider === "zoonk" && plan.referenceId === schoolId;

  if (!plans.every((plan) => isOwnTrial(plan))) {
    return "taken";
  }

  await endTrials({ now: startsAt, plans, timeZone: family.timeZone, tx });
  return "free";
}

export type SavedCardPlan = {
  /** The school has a plan on those days already, so this one gives its money back. */
  isExtra: boolean;
  plan: CardPlan;
  schoolId: string;
  subscription: Stripe.Subscription;
};

function isPlan(row: Pick<Subscription, "status">): boolean {
  return !isNeverPaid(row.status);
}

async function saveRead(
  tx: TransactionClient,
  subscription: Stripe.Subscription,
): Promise<SavedCardPlan | null> {
  const plan = readCardPlan(subscription);

  if (!plan) {
    return null;
  }

  const known = await tx.query.subscriptions.findFirst({
    where: { provider: "stripe", stripeSubscriptionId: subscription.id },
  });

  const row = { ...toRow(subscription, plan), seats: countPaid({ known, plan, subscription }) };

  // Metadata is only a claim. The customer is the one we made for this school.
  const owner = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { stripeCustomerId: sameAs(row.stripeCustomerId) },
    with: { school: { columns: { id: true } } },
  });

  if (!owner?.school || owner.id !== plan.organizationId) {
    reportFailure("A subscription named a school it doesn't belong to", {
      tags: { "stripe.subscription": subscription.id },
    });

    return null;
  }

  const schoolId = owner.id;
  const saved = { plan, schoolId, subscription };

  const becomesPlan = isPlan(row) && !row.endedAt && !(known && isPlan(known));

  if (becomesPlan && (await claimDays({ schoolId, startsAt: row.periodStart, tx })) === "taken") {
    return { ...saved, isExtra: true };
  }

  await (known
    ? tx
        .update(tables.subscriptions)
        .set(row)
        .where(eq(tables.subscriptions.id, known.id))
        .returning()
        .then(foundRow)
    : tx
        .insert(tables.subscriptions)
        .values({
          ...row,
          provider: "stripe",
          referenceId: schoolId,
          stripeSubscriptionId: subscription.id,
        })
        .returning()
        .then(foundRow));

  return { ...saved, isExtra: false };
}

function readSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
  return stripeClient.subscriptions.retrieve(subscriptionId, {
    // A price says its own amount in dollars, and any other currency only when it's asked for.
    expand: ["items.data.price.currency_options", "latest_invoice.payments"],
  });
}

/** For changing one at Stripe while nobody else does, from how it is by then. */
export function withPlanLocked(
  subscriptionId: string,
  change: (subscription: Stripe.Subscription) => Promise<void>,
): Promise<void> {
  return db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);
    await change(await readSubscription(subscriptionId));
  }, READ_STRIPE);
}

/**
 * Makes our copy of a school's subscription match Stripe's, as it is now and not as an event saw it. Null for
 * one that isn't a school's.
 */
export function saveCardPlan(subscriptionId: string): Promise<SavedCardPlan | null> {
  return db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);
    return saveRead(tx, await readSubscription(subscriptionId));
  }, READ_STRIPE);
}

/** Takes back stopping one, once the days after it are claimed like any new plan's. */
export function keepCardPlan({
  schoolId,
  subscriptionId,
}: {
  schoolId: string;
  subscriptionId: string;
}): Promise<"done" | "hasPlan"> {
  return db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);

    const { id } = foundRow(
      await tx.query.subscriptions.findFirst({
        where: { provider: "stripe", referenceId: schoolId, stripeSubscriptionId: subscriptionId },
      }),
    );

    if ((await claimDays({ ownId: id, schoolId, startsAt: new Date(), tx })) === "taken") {
      return "hasPlan";
    }

    await stripeClient.subscriptions.update(subscriptionId, { cancel_at_period_end: false });
    await saveRead(tx, await readSubscription(subscriptionId));
    return "done";
  }, READ_STRIPE);
}
