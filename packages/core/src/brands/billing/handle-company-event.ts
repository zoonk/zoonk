import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { refundLatestPayment, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { ACTIVE_OWNER, keepOwned } from "../team/keep-owned";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { askBilling } from "./ask-billing";
import { billPeriod, listPeriodsToBill } from "./bill-period";
import { readCompanyId, saveCompanySubscription } from "./save-company-subscription";
import { tidyBill } from "./tidy-bill";
import type Stripe from "stripe";

function getId(object: string | { id: string } | null | undefined): string | null {
  return typeof object === "string" ? object : (object?.id ?? null);
}

/** The renewal's invoice, while Stripe still waits for what the ended period used. */
async function findRenewalDraft(subscription: Stripe.Subscription): Promise<Stripe.Invoice | null> {
  const id = getId(subscription.latest_invoice);
  const invoice = id ? await stripeClient.invoices.retrieve(id) : null;

  return invoice?.status === "draft" && invoice.billing_reason === "subscription_cycle"
    ? invoice
    : null;
}

type CompanySubscription = { organizationId: string; subscription: Stripe.Subscription };

async function billEndedPeriods({
  organizationId,
  subscription,
}: CompanySubscription): Promise<void> {
  const [period, ...later] = await listPeriodsToBill(organizationId);
  const customerId = getId(subscription.customer);

  if (!period || !customerId) {
    return;
  }

  const draft = subscription.ended_at === null ? await findRenewalDraft(subscription) : null;
  const bill = { cardId: getId(subscription.default_payment_method), customerId, draft };

  await billPeriod({ ...bill, period });
  await Promise.all(later.map((next) => billPeriod({ ...bill, period: next })));
}

/**
 * Brings one company subscription up to date from what Stripe says now: our copy of it, the bill of
 * its period, and every ended period that isn't on an invoice yet. Every event and the hourly run
 * call this, so a repeated, late or missed event ends in the same place.
 *
 * Whoever lost their page has no dashboard to cancel from, so their plan ends here at once. A
 * checkout or a renewal paid after that bought nothing, so its money goes back, even when the
 * payment only succeeds once the plan is over. A page whose only owner deleted their account stays
 * up: an admin owns it from then, or its plan ends with the month that's paid, as if they had
 * canceled.
 */
export async function syncCompanySubscription(subscriptionId: string): Promise<void> {
  const found = await saveCompanySubscription(subscriptionId);

  if (!found) {
    return;
  }

  const { hasOwner, lostAt } = await readPage(found.organizationId);

  const isOwned = lostAt !== null || hasOwner || (await keepOwned(found.organizationId));

  const isChanged = lostAt
    ? await endPlan(found.subscription)
    : !isOwned && (await endWithMonth(found.subscription));

  const saved = isChanged ? await saveCompanySubscription(subscriptionId) : found;

  if (!saved) {
    return;
  }

  if (await endSecondSubscription(saved)) {
    await saveCompanySubscription(subscriptionId);
    return;
  }

  await billEndedPeriods(saved);

  if (lostAt) {
    await refundMonth({ paidAfter: lostAt, subscription: saved.subscription });
  }
}

const LIVE_STATUSES = new Set<Stripe.Subscription.Status>([
  "active",
  "past_due",
  "trialing",
  "unpaid",
]);

/** `lostAt` is when the company lost its page, because it was taken down or went to someone else. */
async function readPage(
  organizationId: string,
): Promise<{ hasOwner: boolean; lostAt: Date | null }> {
  const { brandSite, hiddenFrom, members } = foundRow(
    await db.query.organizations.findFirst({
      columns: {},
      where: { id: organizationId },
      with: {
        brandSite: { columns: { removedAt: true } },
        hiddenFrom: true,
        members: { columns: { id: true }, limit: 1, where: ACTIVE_OWNER },
      },
    }),
  );

  return {
    hasOwner: members.length > 0,
    lostAt: hiddenFrom?.createdAt ?? brandSite?.removedAt ?? null,
  };
}

/** False when it had ended already. */
async function endPlan(subscription: Stripe.Subscription): Promise<boolean> {
  if (!LIVE_STATUSES.has(subscription.status)) {
    return false;
  }

  await stripeClient.subscriptions.cancel(subscription.id, { prorate: false });
  return true;
}

/** False when it had ended, or was ending, already. */
async function endWithMonth(subscription: Stripe.Subscription): Promise<boolean> {
  if (
    !LIVE_STATUSES.has(subscription.status) ||
    subscription.cancel_at_period_end ||
    subscription.cancel_at !== null
  ) {
    return false;
  }

  await stripeClient.subscriptions.update(subscription.id, { cancel_at_period_end: true });
  return true;
}

/**
 * Two checkouts paid at once would charge the company every month twice, so the first stays and the
 * newer ends at once with its money back.
 */
async function endSecondSubscription({
  organizationId,
  subscription,
}: CompanySubscription): Promise<boolean> {
  const others = await db.$count(
    tables.subscriptions,
    matching.subscriptions({
      endedAt: { isNull: true },
      plan: COMPANY_PLAN.name,
      referenceId: organizationId,
      stripeSubscriptionId: { ne: subscription.id },
    }),
  );

  if (others === 0 || !LIVE_STATUSES.has(subscription.status)) {
    return false;
  }

  const { data } = await stripeClient.subscriptions.list({
    customer: getId(subscription.customer) ?? undefined,
    status: "all",
  });

  const [first] = data
    .filter((entry) => LIVE_STATUSES.has(entry.status) && readCompanyId(entry) !== null)
    .toSorted((a, b) => a.created - b.created || a.id.localeCompare(b.id));

  if (!first || first.id === subscription.id) {
    return false;
  }

  await refundMonth({ subscription });
  await stripeClient.subscriptions.cancel(subscription.id, { prorate: false });

  reportFailure("A company paid for its plan twice, so the second was refunded", {
    tags: { "stripe.subscription": subscription.id },
  });

  return true;
}

/**
 * Gives back what the plan's latest month cost, once. Usage of the month before that shares its
 * invoice was used, so it stays paid.
 */
async function refundMonth({
  paidAfter,
  subscription,
}: {
  /** Leaves alone what was paid before. */
  paidAfter?: Date;
  subscription: Stripe.Subscription;
}): Promise<void> {
  const invoiceId = getId(subscription.latest_invoice);

  const invoice = invoiceId
    ? await stripeClient.invoices.retrieve(invoiceId, { expand: ["payments"] })
    : null;

  const payment = invoice?.payments?.data.find(({ status }) => status === "paid");
  const paidAt = payment?.status_transitions.paid_at;

  if (!invoice || !payment || (paidAfter && (!paidAt || toDate(paidAt) <= paidAfter))) {
    return;
  }

  const usage = invoice.lines.data
    .filter((line) => line.metadata.periodId)
    .reduce((sum, line) => sum + line.amount, 0);

  await refundLatestPayment({
    owed: (payment.amount_paid ?? 0) - usage,
    subscription: { ...subscription, latest_invoice: invoice },
  });
}

export function getSubscriptionId({ data: { object } }: Stripe.Event): string | null {
  if (object.object === "subscription") {
    return object.id;
  }

  if (object.object === "checkout.session") {
    return getId(object.subscription);
  }

  return object.object === "invoice"
    ? getId(object.parent?.subscription_details?.subscription)
    : null;
}

/** What an event says is read fresh from Stripe, so its order and repeats never matter. */
export async function handleCompanyEvent(event: Stripe.Event): Promise<void> {
  const id = getSubscriptionId(event);

  if (id) {
    await syncCompanySubscription(id);
  }
}

/** A checkout left open can be paid for a day. */
const LATE_CHECKOUT_MS = 2 * MS_PER_DAY;

/**
 * Every company that ever went to Stripe, one whose checkout we never heard of included. Whoever
 * lost their page is here only until their plan ended and its last bill went out.
 */
export async function listBilledCompanies(): Promise<string[]> {
  const running = await db.query.subscriptions.findMany({
    columns: { referenceId: true },
    where: { endedAt: { isNull: true }, plan: COMPANY_PLAN.name, provider: "stripe" },
  });

  const companies = await db.query.organizations.findMany({
    columns: { id: true },
    where: {
      OR: [
        { brandSite: true },
        { id: { in: running.map((plan) => plan.referenceId) } },
        { hiddenFrom: { createdAt: { gt: new Date(Date.now() - LATE_CHECKOUT_MS) } } },
        { brandPeriods: { billedAt: { isNull: true } } },
      ],
      stripeCustomerId: { isNotNull: true },
    },
  });

  return companies.map(({ id }) => id);
}

/** Repairs what a missed event or a run that died left behind for one company. */
export async function reconcileCompanyBill(organizationId: string): Promise<void> {
  const company = await db.query.organizations.findFirst({
    columns: { stripeCustomerId: true },
    where: { id: organizationId },
  });

  if (!company?.stripeCustomerId) {
    return;
  }

  const { data } = await stripeClient.subscriptions.list({
    customer: company.stripeCustomerId,
    status: "all",
  });

  const own = data
    .filter((subscription) => readCompanyId(subscription) !== null)
    .toSorted((a, b) => b.created - a.created);

  const current = own.filter((subscription, index) => index === 0 || !subscription.ended_at);

  // One at a time: each closes periods the next one reads.
  for (const { id } of current) {
    // oxlint-disable-next-line no-await-in-loop -- Two subscriptions of one company share its bills.
    await syncCompanySubscription(id);
  }

  await tidyBill(organizationId);
}

/**
 * For a company that just lost its page or its only owner: that's already done, so when Stripe
 * doesn't answer, the hourly run ends the plan.
 */
export async function endLostPlan(organizationId: string): Promise<void> {
  const paying = await db.$count(
    tables.organizations,
    matching.organizations({ id: organizationId, stripeCustomerId: { isNotNull: true } }),
  );

  if (paying === 0) {
    return;
  }

  const { error } = await safeAsync(() => askBilling({ ask: "reconcile", organizationId }));

  if (error) {
    reportFailure("A company lost its page or its owner, and its plan isn't ending yet", {
      error,
      key: organizationId,
    });
  }
}
