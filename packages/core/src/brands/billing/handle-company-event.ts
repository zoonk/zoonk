import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { readPlans } from "../../contracts/read-plans";
import { TEAMS_PLAN } from "../../teams/money/_utils/teams-plan";
import { endCeilingOncePaid } from "../../teams/money/end-ceiling-once-paid";
import { letWaitingIn } from "../../teams/people/let-waiting-in";
import { readBillTerms } from "./_utils/bill-terms";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";
import { openContractMonths } from "./_utils/period";
import { listPeriodsToBill } from "./_utils/periods-to-bill";
import { refundMonth } from "./_utils/refund-month";
import { getStripeId } from "./_utils/stripe-id";
import { askBilling } from "./ask-billing";
import { billContractPeriods } from "./bill-contract-period";
import { billPeriod } from "./bill-period";
import { cancelOverCard } from "./cancel-over-card";
import { readCompanyId, saveCompanySubscription } from "./save-company-subscription";
import { tidyBill } from "./tidy-bill";
import type Stripe from "stripe";

/** The renewal's invoice, while Stripe still waits for what the ended period used. */
async function findRenewalDraft(subscription: Stripe.Subscription): Promise<Stripe.Invoice | null> {
  const id = getStripeId(subscription.latest_invoice);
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
  const customerId = getStripeId(subscription.customer);

  if (!period || !customerId) {
    return;
  }

  const draft = subscription.ended_at === null ? await findRenewalDraft(subscription) : null;
  const bill = { cardId: getStripeId(subscription.default_payment_method), customerId, draft };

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
 * payment only succeeds once the plan is over.
 */
export async function syncCompanySubscription(subscriptionId: string): Promise<void> {
  const found = await saveCompanySubscription(subscriptionId);

  if (!found) {
    return;
  }

  const lostAt = await findLostAt(found.organizationId);

  const changed = lostAt ? await endPlan(found.subscription) : await cancelOverCard(found);

  const saved = changed ? await saveCompanySubscription(subscriptionId) : found;

  if (!saved) {
    return;
  }

  if (await endSecondSubscription(saved)) {
    await saveCompanySubscription(subscriptionId);
    return;
  }

  await billEndedPeriods(saved);
  const customerId = getStripeId(saved.subscription.customer);

  if (customerId) {
    await endCeilingOncePaid({ customerId, organizationId: saved.organizationId });
  }

  await letWaitingIn(saved.organizationId);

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

/** When the company lost its page, because it was taken down or went to someone else. */
async function findLostAt(organizationId: string): Promise<Date | null> {
  const company = foundRow(
    await db.query.organizations.findFirst({
      columns: {},
      where: { id: organizationId },
      with: { brandSite: { columns: { removedAt: true } }, hiddenFrom: true },
    }),
  );

  return company.hiddenFrom?.createdAt ?? company.brandSite?.removedAt ?? null;
}

/** False when it had ended already. */
async function endPlan(subscription: Stripe.Subscription): Promise<boolean> {
  if (!LIVE_STATUSES.has(subscription.status)) {
    return false;
  }

  await stripeClient.subscriptions.cancel(subscription.id, { prorate: false });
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
  const { product } = await readBillTerms(db, organizationId);

  const { cards } = await readPlans({
    now: new Date(),
    organizationIds: [organizationId],
    product,
  });

  const over = new Set(cards.flatMap((card) => (card.isOver ? card.stripeSubscriptionId : [])));

  const hasOther = cards.some(
    ({ isOver, stripeSubscriptionId }) => !isOver && stripeSubscriptionId !== subscription.id,
  );

  if (!hasOther || !LIVE_STATUSES.has(subscription.status)) {
    return false;
  }

  const { data } = await stripeClient.subscriptions.list({
    customer: getStripeId(subscription.customer) ?? undefined,
    status: "all",
  });

  // One a contract ended isn't the first, though Stripe hasn't heard yet.
  const [first] = data
    .filter(
      (entry) =>
        LIVE_STATUSES.has(entry.status) && readCompanyId(entry) !== null && !over.has(entry.id),
    )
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

function getSubscriptionId({ data: { object } }: Stripe.Event): string | null {
  if (object.object === "subscription") {
    return object.id;
  }

  if (object.object === "checkout.session") {
    return getStripeId(object.subscription);
  }

  return object.object === "invoice"
    ? getStripeId(object.parent?.subscription_details?.subscription)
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
 * Every company with a plan, by card or by contract, and every one that ever went to Stripe, a checkout we never
 * heard of included. Whoever lost their page is here only until their plan ended and its last bill went out.
 */
export async function listBilledCompanies(): Promise<string[]> {
  const running = await db.query.subscriptions.findMany({
    columns: { referenceId: true },
    where: { endedAt: { isNull: true }, plan: { in: [COMPANY_PLAN.name, TEAMS_PLAN.name] } },
  });

  const companies = await db.query.organizations.findMany({
    columns: { id: true },
    where: {
      OR: [
        { id: { in: running.map((plan) => plan.referenceId) } },
        { brandPeriods: { billedAt: { isNull: true } } },
        {
          OR: [
            { brandSite: true },
            { kind: "teams" },
            { hiddenFrom: { createdAt: { gt: new Date(Date.now() - LATE_CHECKOUT_MS) } } },
          ],
          stripeCustomerId: { isNotNull: true },
        },
      ],
    },
  });

  return companies.map(({ id }) => id);
}

async function syncWithStripe(organizationId: string): Promise<void> {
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
}

async function openMissedMonths(organizationId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockBill(tx, organizationId);
    const now = new Date();
    const { product } = await readBillTerms(tx, organizationId);

    if (product === "teams") {
      await openContractMonths(tx, { now, organizationId });
    }
  });
}

/**
 * Repairs what a missed event or a run that died left behind for one company, however it pays. What our own contracts
 * owe comes first, so it never waits for Stripe to answer.
 */
export async function reconcileCompanyBill(organizationId: string): Promise<void> {
  await openMissedMonths(organizationId);
  await billContractPeriods(organizationId);
  await syncWithStripe(organizationId);
  await letWaitingIn(organizationId);
  await tidyBill(organizationId);
}

/**
 * For a company that just lost its page: that's already done, so when Stripe doesn't answer, the
 * hourly run ends the plan.
 */
export async function endPlanOfLostPage(organizationId: string): Promise<void> {
  const paying = await db.$count(
    tables.organizations,
    matching.organizations({ id: organizationId, stripeCustomerId: { isNotNull: true } }),
  );

  if (paying === 0) {
    return;
  }

  const { error } = await safeAsync(() => askBilling({ ask: "reconcile", organizationId }));

  if (error) {
    reportFailure("A company lost its page and its plan hasn't ended yet", {
      error,
      key: organizationId,
    });
  }
}
