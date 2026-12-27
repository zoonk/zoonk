import "server-only";
import { sendSchoolFirstPayment, sendSchoolPaymentFailed } from "@zoonk/auth/school-emails";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { isUnpaid, stopSubscription, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow } from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getSchoolsApp } from "../schools-app";
import { countBilled } from "./card-plan";
import {
  type SavedCardPlan,
  getId,
  getItem,
  getStudentPrice,
  withPlanLocked,
} from "./save-card-plan";
import type Stripe from "stripe";

/**
 * A card that fails this long ends the plan, which then ends like any other. It's well under a month, since the
 * next bill would start the count again. Stripe may give up sooner, by the account's own setting for every plan,
 * so nobody is told a day.
 */
const FAILING_DAYS = 14;
/** Students are counted again each of the last days, so the last one before the bill is the count. */
const COUNTING_DAYS = 2;
/** Before a trial's card pays for the first time, as card networks ask: a week, and no more. */
const NOTICE_DAYS = 7;

function daysUntil(seconds: number, now: Date): number {
  return (toDate(seconds).getTime() - now.getTime()) / MS_PER_DAY;
}

/** Since when a card has been failing, which is when the unpaid bill came. */
function getFailingSince(subscription: Stripe.Subscription): Date | null {
  return isUnpaid(subscription) ? toDate(getItem(subscription).current_period_start) : null;
}

/** The next month's bill, for whoever studies there now, at the price it has. It changes nothing that was paid. */
async function countAgain({ plan, schoolId, subscription }: SavedCardPlan): Promise<boolean> {
  const students = await countBilled(schoolId);

  if (getItem(subscription).quantity === students && plan.students === students) {
    return false;
  }

  await withPlanLocked(subscription.id, async (now) => {
    await stripeClient.subscriptions.update(now.id, {
      items: [{ id: getItem(now).id, quantity: students }],
      // Only the count: which plan it is may have changed since it was read.
      metadata: { students: String(students) },
      proration_behavior: "none",
    });
  });

  return true;
}

type Notice = "failed" | "firstPayment";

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
  saved: { schoolId, subscription },
}: {
  notice: Notice;
  saved: SavedCardPlan;
}): Promise<void> {
  const customer = await stripeClient.customers.retrieve(getId(subscription.customer) ?? "");

  if (customer.deleted || !customer.email) {
    return;
  }

  // Paying puts the name on the card there, so the school's own is ours to say.
  const { name: school, timeZone } = foundRow(
    await db.query.schools.findFirst({
      columns: { name: true, timeZone: true },
      where: { id: schoolId },
    }),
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

  const { currency, perStudent } = getStudentPrice(subscription);
  const students = await countBilled(schoolId);

  await sendSchoolFirstPayment({
    ...about,
    amount: perStudent * students,
    currency,
    on: parseIsoDay(getIsoDay({ now: toDate(getItem(subscription).current_period_end), timeZone })),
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

/** What a running plan needs today: an end when nobody pays, a word before the first bill, and the count for each. */
export async function tendCardPlan(saved: SavedCardPlan): Promise<"changed" | "same"> {
  const { subscription } = saved;
  const now = new Date();
  const failingSince = getFailingSince(subscription);

  if (failingSince) {
    if (now.getTime() - failingSince.getTime() >= FAILING_DAYS * MS_PER_DAY) {
      await stopSubscription({ reason: "Its card failed for two weeks", subscription });
      return "changed";
    }

    await tell("failed", saved);
    return "same";
  }

  const isStopping = subscription.cancel_at_period_end || subscription.cancel_at !== null;
  const days = daysUntil(getItem(subscription).current_period_end, now);

  // A word before every month's bill would be noise: its invoice says it.
  if (subscription.status === "trialing" && days <= NOTICE_DAYS && !isStopping) {
    await tell("firstPayment", saved);
  }

  // Counted even when it's stopping: someone who keeps it in the last hours pays for today's students.
  return days <= COUNTING_DAYS && (await countAgain(saved)) ? "changed" : "same";
}
