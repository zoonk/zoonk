import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { listStripeInvoices } from "../../brands/billing/list-invoices";
import { type SchoolBill } from "./bill-ask";
import { quoteSchool } from "./card-plan";
import { findRunning, previewUpgrade } from "./change-card-plan";
import { type SavedCardPlan, getId, getItem } from "./save-card-plan";
import { FAILING_DAYS, getFailingSince } from "./tend-card-plan";

async function readRunning(running: SavedCardPlan): Promise<SchoolBill["running"]> {
  const { plan, schoolId, subscription } = running;
  const item = getItem(subscription);
  const failingSince = getFailingSince(subscription);
  const unit = item.price.unit_amount ?? 0;
  const quantity = item.quantity ?? 1;
  const isPerStudent = quantity === plan.students;

  const [customer, next, upgrade] = await Promise.all([
    stripeClient.customers.retrieve(getId(subscription.customer) ?? ""),
    quoteSchool({ plan: plan.plan, schoolId }),
    previewUpgrade(running),
  ]);

  return {
    amount: unit * quantity,
    currency: item.price.currency,
    email: customer.deleted ? null : customer.email,
    isTrial: subscription.status === "trialing",
    next: { amount: next.amount, students: next.students },
    payBy: failingSince
      ? new Date(failingSince.getTime() + FAILING_DAYS * MS_PER_DAY).toISOString()
      : null,
    perStudent: isPerStudent ? unit : null,
    renewsAt: toDate(item.current_period_end).toISOString(),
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

  return { invoices: invoices.filter(({ amountCents }) => amountCents > 0), running };
}
