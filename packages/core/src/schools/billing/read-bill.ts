import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { listStripeInvoices } from "../../brands/billing/list-invoices";
import { type SchoolBill } from "./bill-ask";
import { quoteSchool } from "./card-plan";
import { findRunning, previewUpgrade } from "./change-card-plan";
import { type SavedCardPlan, getId, getItem } from "./save-card-plan";
import { findCustomer } from "./sync-card-plan";
import { readWaiting } from "./waiting-plan";

async function readRunning(running: SavedCardPlan): Promise<SchoolBill["running"]> {
  const { plan, schoolId, subscription } = running;
  const item = getItem(subscription);
  const unit = item.price.unit_amount ?? 0;
  const quantity = item.quantity ?? 1;
  const isPerStudent = quantity === plan.students;

  const { timeZone } = foundRow(
    await db.query.schools.findFirst({ columns: { timeZone: true }, where: { id: schoolId } }),
  );

  const endsAt = toDate(item.current_period_end);
  const toDay = (moment: Date) => getIsoDay({ now: moment, timeZone });

  const [customer, next, upgrade] = await Promise.all([
    stripeClient.customers.retrieve(getId(subscription.customer) ?? ""),
    quoteSchool({ plan: plan.plan, schoolId }),
    previewUpgrade(running),
  ]);

  return {
    amount: unit * quantity,
    currency: item.price.currency,
    email: customer.deleted ? null : customer.email,
    isFailing: isUnpaid(subscription),
    isTrial: subscription.status === "trialing",
    lastDay: toDay(new Date(endsAt.getTime() - 1)),
    next: { amount: next.amount, students: next.students },
    perStudent: isPerStudent ? unit : null,
    plan: plan.plan,
    renewsOn: toDay(endsAt),
    stops: subscription.cancel_at_period_end || subscription.cancel_at !== null,
    students: plan.students,
    upgrade,
  };
}

/** Everything Stripe knows of a school's bill, for whoever handles its money. */
export async function readBill(schoolId: string): Promise<SchoolBill> {
  const [running, invoices] = await Promise.all([
    findRunning(schoolId).then((plan) => plan && readRunning(plan)),
    listStripeInvoices(schoolId),
  ]);

  const customer = running ? null : await findCustomer(schoolId);

  return {
    invoices: invoices.filter(({ amountCents }) => amountCents > 0),
    running,
    waiting: customer ? await readWaiting(customer) : null,
  };
}
