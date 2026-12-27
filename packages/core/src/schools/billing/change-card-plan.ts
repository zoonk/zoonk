import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import { getPortalConfigurationId } from "../../brands/billing/open-portal";
import { findPlan } from "../../contracts/find-plans";
import { type SchoolPlanName } from "../plans/school-plan";
import { getSchoolsApp } from "../schools-app";
import { toMetadata } from "./card-plan";
import { quoteInStripe } from "./read-prices";
import {
  type SavedCardPlan,
  getItem,
  isMonthPaid,
  keepCardPlan,
  saveCardPlan,
} from "./save-card-plan";
import { findCustomer } from "./sync-card-plan";
import type Stripe from "stripe";

const EVERY_LESSON: SchoolPlanName = "schoolAndLessons";

/** The plan it has now, when that's its own card's, read fresh. A bill that waits is none yet. */
export async function findRunning(schoolId: string): Promise<SavedCardPlan | null> {
  const holder = { id: schoolId, lenderId: null };
  const { current } = await findPlan({ holder, now: new Date(), product: "schools" });

  const row = current && (await db.query.subscriptions.findFirst({ where: { id: current.id } }));
  const saved = row?.stripeSubscriptionId ? await saveCardPlan(row.stripeSubscriptionId) : null;
  return saved && !saved.isExtra && !saved.subscription.ended_at ? saved : null;
}

function isStopping({ cancel_at, cancel_at_period_end }: Stripe.Subscription): boolean {
  return cancel_at_period_end || cancel_at !== null;
}

/** What was paid stays: the plan goes on to the end of its month, or of its trial, and isn't charged again. */
export async function stopRenewing(schoolId: string): Promise<boolean> {
  const running = await findRunning(schoolId);

  if (!running || isStopping(running.subscription)) {
    return false;
  }

  await stripeClient.subscriptions.update(running.subscription.id, { cancel_at_period_end: true });
  await saveCardPlan(running.subscription.id);
  return true;
}

/** Refused once another plan is agreed for the days after this one. */
export async function renewAgain(schoolId: string): Promise<"done" | "hasPlan" | "notYours"> {
  const running = await findRunning(schoolId);

  return running && isStopping(running.subscription)
    ? keepCardPlan({ schoolId, subscriptionId: running.subscription.id })
    : "notYours";
}

/**
 * Lessons for the students already counted. Null for a plan that has them, or whose month isn't paid yet, which takes
 * Stripe about an hour: the difference is on top of what was paid.
 */
async function toUpgrade({ plan, subscription }: SavedCardPlan) {
  if (plan.plan === EVERY_LESSON || !isMonthPaid(subscription) || isStopping(subscription)) {
    return null;
  }

  const { currency } = subscription;
  const quote = await quoteInStripe({ currency, plan: EVERY_LESSON, students: plan.students });

  // A plan is paid in one currency for as long as it runs.
  return quote.currency === currency ? { quote, subscription } : null;
}

type Upgrade = NonNullable<Awaited<ReturnType<typeof toUpgrade>>>;

/** Its one line, for the same students in the other price. */
function toItems({ quote: { priceId, students }, subscription }: Upgrade) {
  return [{ id: getItem(subscription).id, price: priceId, quantity: students }];
}

/** What lessons cost: the difference for the rest of this month now, and each month after. */
export async function previewUpgrade(
  running: SavedCardPlan,
): Promise<{ dueNow: number; monthly: number } | null> {
  const upgrade = await toUpgrade(running);

  if (!upgrade) {
    return null;
  }

  const { quote, subscription } = upgrade;

  if (subscription.status === "trialing") {
    return { dueNow: 0, monthly: quote.amount };
  }

  const invoice = await stripeClient.invoices.createPreview({
    subscription: subscription.id,
    subscription_details: { items: toItems(upgrade), proration_behavior: "always_invoice" },
  });

  return { dueNow: Math.max(0, invoice.amount_due), monthly: quote.amount };
}

async function applyUpgrade(schoolId: string, upgrade: Upgrade): Promise<void> {
  const { quote, subscription } = upgrade;

  await stripeClient.subscriptions.update(subscription.id, {
    items: toItems(upgrade),
    metadata: toMetadata({
      organizationId: schoolId,
      plan: EVERY_LESSON,
      students: quote.students,
    }),
    // A card that refuses the difference leaves the plan as it was.
    payment_behavior: "error_if_incomplete",
    proration_behavior: "always_invoice",
  });

  await saveCardPlan(subscription.id);
}

export async function addLessons(schoolId: string): Promise<"cardFailed" | "done" | "notYours"> {
  const running = await findRunning(schoolId);
  const upgrade = running && (await toUpgrade(running));

  if (!upgrade) {
    return "notYours";
  }

  try {
    await applyUpgrade(schoolId, upgrade);
    return "done";
    // A refused card is the person's to know, and anything else throws again.
  } catch (error) {
    if (error instanceof stripeClient.errors.StripeCardError) {
      return "cardFailed";
    }

    throw error;
  }
}

/** Stripe's own page for the card, the billing details and who the invoices go to. */
export async function openCardPage(schoolId: string): Promise<string | null> {
  const customer = await findCustomer(schoolId);

  if (!customer) {
    return null;
  }

  const session = await stripeClient.billingPortal.sessions.create({
    configuration: await getPortalConfigurationId(),
    customer,
    return_url: new URL("/settings/contract", getSchoolsApp()).toString(),
  });

  return session.url;
}
