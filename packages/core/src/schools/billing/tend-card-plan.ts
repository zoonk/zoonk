import "server-only";
import { sendSchoolPaymentFailed, sendSchoolRenewal } from "@zoonk/auth/school-emails";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { isUnpaid, stopSubscription, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getSchoolsApp } from "../schools-app";
import { quoteSchool, toLine, toMetadata } from "./card-plan";
import { type SavedCardPlan, getId, getItem } from "./save-card-plan";
import type Stripe from "stripe";

/**
 * A card that fails this long ends the plan, which then ends like any other. Stripe may give up sooner, by the
 * account's own setting for every plan, so nobody is told a day.
 */
const FAILING_DAYS = 30;
/** Students are counted again each of the last days, so the last one before the bill is the count. */
const COUNTING_DAYS = 2;
const NOTICE_DAYS = 30;

function daysUntil(seconds: number, now: Date): number {
  return (toDate(seconds).getTime() - now.getTime()) / MS_PER_DAY;
}

/** Since when a card has been failing, which is when the unpaid bill came. */
function getFailingSince(subscription: Stripe.Subscription): Date | null {
  return isUnpaid(subscription) ? toDate(getItem(subscription).current_period_start) : null;
}

/** The next month's bill, for whoever studies there now. It changes nothing that was paid. */
async function countAgain({ plan, schoolId, subscription }: SavedCardPlan): Promise<boolean> {
  const quote = await quoteSchool({ plan: plan.plan, schoolId });
  const { price, quantity } = toLine(quote);
  const item = getItem(subscription);
  const isSame = item.quantity === quantity && item.price.unit_amount === price.unit_amount;

  if (isSame && plan.students === quote.students) {
    return false;
  }

  const product = getId(item.price.product);

  if (!product) {
    throw new Error(`Subscription ${subscription.id} has no product`);
  }

  await stripeClient.subscriptions.update(subscription.id, {
    items: [{ id: item.id, price_data: { ...price, product }, quantity }],
    metadata: toMetadata({ ...plan, students: quote.students }),
    proration_behavior: "none",
  });

  return true;
}

type Notice = "failed" | "renewal";

/** Each notice once for each bill. Stripe keeps which went out, written before it's sent. */
async function claimNotice({
  notice,
  subscription,
}: {
  notice: Notice;
  subscription: Stripe.Subscription;
}): Promise<boolean> {
  const { current_period_end: end, current_period_start: start } = getItem(subscription);
  const bill = String(notice === "failed" ? start : end);
  const key = `${notice}Notice`;

  if (subscription.metadata[key] === bill) {
    return false;
  }

  await stripeClient.subscriptions.update(subscription.id, { metadata: { [key]: bill } });
  return true;
}

async function sendNotice({
  notice,
  saved: { plan, schoolId, subscription },
}: {
  notice: Notice;
  saved: SavedCardPlan;
}): Promise<void> {
  const customer = await stripeClient.customers.retrieve(getId(subscription.customer) ?? "");

  if (customer.deleted || !customer.email) {
    return;
  }

  // Paying puts the name on the card there, so the school's own is ours to say.
  const { name: school } = foundRow(
    await db.query.organizations.findFirst({ columns: { name: true }, where: { id: schoolId } }),
  );

  const [language = "en"] = customer.preferred_locales ?? [];

  const about = {
    email: customer.email,
    language,
    school,
    url: new URL("/settings/contract", getSchoolsApp()).toString(),
  };

  if (notice === "failed") {
    await sendSchoolPaymentFailed(about);

    return;
  }

  const { amount, currency, students } = await quoteSchool({ plan: plan.plan, schoolId });

  await sendSchoolRenewal({
    ...about,
    amount,
    currency,
    on: toDate(getItem(subscription).current_period_end),
    students,
  });
}

/** An email that fails is reported and stops nothing: the page says the same. */
async function tell(notice: Notice, saved: SavedCardPlan): Promise<void> {
  if (!(await claimNotice({ notice, subscription: saved.subscription }))) {
    return;
  }

  const { error } = await safeAsync(() => sendNotice({ notice, saved }));

  if (error) {
    reportFailure("A school wasn't told about its bill", {
      error,
      key: saved.schoolId,
      tags: { notice },
    });
  }
}

/** What a running plan needs today: an end when nobody pays, a word before a bill, and the count for it. */
export async function tendCardPlan(saved: SavedCardPlan): Promise<"changed" | "same"> {
  const { subscription } = saved;
  const now = new Date();
  const failingSince = getFailingSince(subscription);

  if (failingSince) {
    if (now.getTime() - failingSince.getTime() >= FAILING_DAYS * MS_PER_DAY) {
      await stopSubscription({ reason: "Its card failed for 30 days", subscription });
      return "changed";
    }

    await tell("failed", saved);
    return "same";
  }

  const isStopping = subscription.cancel_at_period_end || subscription.cancel_at !== null;
  const days = daysUntil(getItem(subscription).current_period_end, now);

  if (days <= NOTICE_DAYS && !isStopping) {
    await tell("renewal", saved);
  }

  // Counted even when it's stopping: someone who keeps it in the last hours pays for today's students.
  return days <= COUNTING_DAYS && (await countAgain(saved)) ? "changed" : "same";
}
