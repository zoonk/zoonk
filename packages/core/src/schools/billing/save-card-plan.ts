import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type Subscription, type TransactionClient, prisma } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { reportFailure } from "@zoonk/utils/logger";
import { lockPlan } from "../../brands/billing/_utils/lock-bill";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { type HeldPlan, isNeverPaid } from "../../contracts/plan-days";
import { toDay } from "../../contracts/shorten-contract";
import { findSigner } from "../staff/give-school-plan";
import { type CardPlan, readCardPlan } from "./card-plan";
import type Stripe from "stripe";

/** Stripe is read inside the write, so it gets longer than a query alone. */
const READ_STRIPE = { timeout: 30_000 };

export function getId(object: string | { id: string } | null | undefined): string | null {
  return typeof object === "string" ? object : (object?.id ?? null);
}

/** The one line a school's subscription has: students, or the smallest bill. */
export function getItem(subscription: Stripe.Subscription): Stripe.SubscriptionItem {
  const [item] = subscription.items.data;

  if (!item) {
    throw new Error(`Subscription ${subscription.id} has no items`);
  }

  return item;
}

function toRow(subscription: Stripe.Subscription, plan: CardPlan) {
  const { current_period_end: end, current_period_start: start } = getItem(subscription);

  return {
    billingInterval: "year",
    cancelAt: subscription.cancel_at ? toDate(subscription.cancel_at) : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    canceledAt: subscription.canceled_at ? toDate(subscription.canceled_at) : null,
    endedAt: subscription.ended_at ? toDate(subscription.ended_at) : null,
    periodEnd: toDate(end),
    periodStart: toDate(start),
    plan: plan.plan,
    seats: plan.students,
    status: subscription.status,
    stripeCustomerId: getId(subscription.customer),
  };
}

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
  await tx.subscription.updateMany({ data: { periodEnd: now }, where: { id: { in: ids } } });

  await tx.organizationContract.updateMany({
    data: { endedAt: now, endedWhy: "Pays by card", endsOn: toDay(getIsoDay({ now, timeZone })) },
    where: { subscriptionId: { in: ids } },
  });
}

/** The other plans on its days, once its trials are out of the way. More than none means it can't stay. */
async function claimDays({
  schoolId,
  startsAt,
  tx,
}: {
  schoolId: string;
  startsAt: Date;
  tx: TransactionClient;
}): Promise<"free" | "taken"> {
  const family = await findSigner(schoolId, tx);

  if (!family) {
    return "taken";
  }

  const plans = await claimPlanDays({
    asked: { coveredIds: [], endsAt: null, referenceId: schoolId, startsAt },
    family,
    product: "schools",
    tx,
  });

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

  const row = toRow(subscription, plan);

  // Metadata is only a claim. The customer is the one we made for this school.
  const owner = await tx.organization.findFirst({
    select: { id: true, school: { select: { id: true } } },
    where: { stripeCustomerId: row.stripeCustomerId },
  });

  if (!owner?.school || owner.id !== plan.organizationId) {
    reportFailure("A subscription named a school it doesn't belong to", {
      tags: { "stripe.subscription": subscription.id },
    });

    return null;
  }

  const schoolId = owner.id;
  const saved = { plan, schoolId, subscription };

  const known = await tx.subscription.findFirst({
    where: { provider: "stripe", stripeSubscriptionId: subscription.id },
  });

  const becomesPlan = isPlan(row) && !row.endedAt && !(known && isPlan(known));

  if (becomesPlan && (await claimDays({ schoolId, startsAt: row.periodStart, tx })) === "taken") {
    return { ...saved, isExtra: true };
  }

  await (known
    ? tx.subscription.update({ data: row, where: { id: known.id } })
    : tx.subscription.create({
        data: {
          ...row,
          provider: "stripe",
          referenceId: schoolId,
          stripeSubscriptionId: subscription.id,
        },
      }));

  return { ...saved, isExtra: false };
}

/**
 * Makes our copy of a school's subscription match Stripe's, as it is now and not as an event saw it. Null for
 * one that isn't a school's.
 */
export function saveCardPlan(subscriptionId: string): Promise<SavedCardPlan | null> {
  return prisma.$transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);

    const subscription = await stripeClient.subscriptions.retrieve(subscriptionId, {
      expand: ["latest_invoice.payments"],
    });

    return saveRead(tx, subscription);
  }, READ_STRIPE);
}
