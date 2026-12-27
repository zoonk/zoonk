import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { refundLatestPayment, stopSubscription } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { getSubscriptionId } from "../../brands/billing/handle-company-event";
import { readCardPlan } from "./card-plan";
import { type SavedCardPlan, saveCardPlan, withPlanLocked } from "./save-card-plan";
import { tendCardPlan } from "./tend-card-plan";
import type Stripe from "stripe";

/** What its last invoice took, to give back. Nothing while it waits for a trial to end. */
function getPaid({ latest_invoice: invoice }: Stripe.Subscription): number {
  const payments = typeof invoice === "string" ? undefined : invoice?.payments?.data;
  return payments?.find(({ status }) => status === "paid")?.amount_paid ?? 0;
}

/**
 * Two checkouts paid at once, or one paid while our team gave a plan: the school had one already, so this
 * one ends at once with its money back.
 */
async function giveBack({
  schoolId,
  subscription,
}: Pick<SavedCardPlan, "schoolId" | "subscription">): Promise<void> {
  // Stripe's event and whoever comes back from paying may both be here.
  if (subscription.ended_at) {
    return;
  }

  const owed = getPaid(subscription);

  if (owed > 0) {
    await refundLatestPayment({ owed, subscription });
  }

  await stopSubscription({ reason: "The school already had a plan", subscription });

  reportFailure("A school paid for a plan it already had, so it got its money back", {
    key: schoolId,
    tags: { "stripe.subscription": subscription.id },
  });
}

/** A plan that ended leaves no bill to pay, since paying it would buy nothing. */
async function dropUnpaid({ subscription }: SavedCardPlan): Promise<void> {
  const { ended_at: endedAt, latest_invoice: invoice } = subscription;

  if (endedAt && invoice && typeof invoice !== "string" && invoice.status === "open") {
    await stripeClient.invoices.voidInvoice(invoice.id);
  }
}

/** Brings one subscription up to date. A repeated, late or missed event ends in the same place. */
async function syncCardPlan(subscriptionId: string): Promise<SavedCardPlan | null> {
  const saved = await saveCardPlan(subscriptionId);

  if (saved?.isExtra) {
    await withPlanLocked(subscriptionId, (subscription) =>
      giveBack({ schoolId: saved.schoolId, subscription }),
    );

    return null;
  }

  if (saved) {
    await dropUnpaid(saved);
  }

  return saved;
}

/** What an event says is read fresh from Stripe, so its order and repeats never matter. */
export async function handleSchoolEvent(event: Stripe.Event): Promise<void> {
  const id = getSubscriptionId(event);

  if (id) {
    await syncCardPlan(id);
  }
}

/** Every school that ever went to Stripe, one whose checkout we never heard of included. */
export async function listCardSchools(): Promise<string[]> {
  const schools = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { organization: { stripeCustomerId: { isNotNull: true } } },
  });

  return schools.map(({ id }) => id);
}

export async function findCustomer(schoolId: string): Promise<string | null> {
  const school = foundRow(
    await db.query.organizations.findFirst({
      columns: { stripeCustomerId: true },
      where: { id: schoolId },
    }),
  );

  return school.stripeCustomerId;
}

/** Reads all of a school's subscriptions from Stripe again, oldest first, since the first one paid stays. */
export async function syncSchoolBill(schoolId: string): Promise<SavedCardPlan[]> {
  const customer = await findCustomer(schoolId);

  if (!customer) {
    return [];
  }

  const { data } = await stripeClient.subscriptions.list({ customer, status: "all" });

  const own = data
    .filter((subscription) => readCardPlan(subscription) !== null)
    .toSorted((a, b) => a.created - b.created);

  const saved: SavedCardPlan[] = [];

  for (const { id } of own) {
    // oxlint-disable-next-line no-await-in-loop -- Two of one school's take turns, so the second sees the first.
    const plan = await syncCardPlan(id);

    if (plan && !plan.subscription.ended_at) {
      saved.push(plan);
    }
  }

  return saved;
}

/** Once a day: whatever an event missed, and what a running plan needs before its next bill. */
export async function tendSchoolBill(schoolId: string): Promise<void> {
  const [plan] = await syncSchoolBill(schoolId);

  if (plan && (await tendCardPlan(plan)) === "changed") {
    await saveCardPlan(plan.subscription.id);
  }
}
