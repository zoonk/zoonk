import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import { getPortalConfigurationId } from "../../brands/billing/open-portal";
import { findPlan } from "../../contracts/find-plans";
import { type SchoolPlanName } from "../plans/school-plan";
import { getSchoolsApp } from "../schools-app";
import { makePlanProduct, quoteSchool, toLine, toMetadata } from "./card-plan";
import {
  type SavedCardPlan,
  getId,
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
async function toUpgrade({ plan, schoolId, subscription }: SavedCardPlan) {
  if (plan.plan === EVERY_LESSON || !isMonthPaid(subscription) || isStopping(subscription)) {
    return null;
  }

  const { students } = plan;
  return { quote: await quoteSchool({ plan: EVERY_LESSON, schoolId, students }), subscription };
}

type Upgrade = NonNullable<Awaited<ReturnType<typeof toUpgrade>>>;

function getProduct(item: Stripe.SubscriptionItem): string {
  const { product } = item.price;
  return typeof product === "string" ? product : product.id;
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
  const item = getItem(subscription);
  const { price, quantity } = toLine(quote);

  if (subscription.status === "trialing") {
    return { dueNow: 0, monthly: quote.amount };
  }

  const invoice = await stripeClient.invoices.createPreview({
    subscription: subscription.id,
    subscription_details: {
      items: [{ id: item.id, price_data: { ...price, product: getProduct(item) }, quantity }],
      proration_behavior: "always_invoice",
    },
  });

  return { dueNow: Math.max(0, invoice.amount_due), monthly: quote.amount };
}

async function applyUpgrade({
  language,
  schoolId,
  upgrade: { quote, subscription },
}: {
  language: string;
  schoolId: string;
  upgrade: Upgrade;
}): Promise<void> {
  const { price, quantity } = toLine(quote);

  const product = await makePlanProduct({
    customer: getId(subscription.customer) ?? "",
    language,
    plan: EVERY_LESSON,
  });

  await stripeClient.subscriptions.update(subscription.id, {
    items: [{ id: getItem(subscription).id, price_data: { ...price, product }, quantity }],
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

export async function addLessons({
  language,
  schoolId,
}: {
  language: string;
  schoolId: string;
}): Promise<"cardFailed" | "done" | "notYours"> {
  const running = await findRunning(schoolId);
  const upgrade = running && (await toUpgrade(running));

  if (!upgrade) {
    return "notYours";
  }

  try {
    await applyUpgrade({ language, schoolId, upgrade });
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
