import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { type BrandPeriod, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { inTurn } from "../../_utils/in-turn";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getTeamsTag } from "../../teams/access/run-teams-capability";
import { TEAMS_PLAN } from "../../teams/money/_utils/teams-plan";
import { endCeilingOncePaid } from "../../teams/money/end-ceiling-once-paid";
import { letWaitingIn } from "../../teams/people/let-waiting-in";
import { cancelNow, isCustomerGone } from "./_utils/ask-stripe-once";
import { readBillLines } from "./_utils/bill-lines";
import { readBillTerms } from "./_utils/bill-terms";
import { closePeriod } from "./_utils/close-period";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";
import { openContractMonths } from "./_utils/period";
import { listPeriodsToBill } from "./_utils/periods-to-bill";
import { refundMonth } from "./_utils/refund-month";
import { getStripeId } from "./_utils/stripe-id";
import { askBilling } from "./ask-billing";
import { billContractPeriods } from "./bill-contract-period";
import { billPeriod } from "./bill-period";
import { expireCheckouts } from "./expire-checkouts";
import { checkUnpaid, noteInvoice } from "./note-unpaid";
import {
  type SavedSubscription,
  readCompanyId,
  saveCompanySubscription,
} from "./save-company-subscription";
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

/** The plan a month is of, as Stripe has it: its card, and its renewal's draft while it goes on. */
async function readPayer(subscription: Stripe.Subscription) {
  return {
    cardId: getStripeId(subscription.default_payment_method),
    customerId: foundRow(getStripeId(subscription.customer)),
    draft: subscription.ended_at === null ? await findRenewalDraft(subscription) : null,
  };
}

/** Stripe has nobody to ask for it anymore, so our team reads that it's still owed, and nothing asks again. */
async function closeUnbilled(periods: readonly BrandPeriod[]): Promise<void> {
  await inTurn(periods, async (period) => {
    const now = new Date();

    await db.transaction(async (tx) => {
      await closePeriod(tx, period);
      const owes = (await readBillLines(tx, period)).length > 0;

      await tx
        .update(tables.brandPeriods)
        .set({ billedAt: now, unpaidSince: owes ? now : null })
        .where(eq(tables.brandPeriods.id, period.id));
    });
  });

  reportFailure("A company's customer was deleted in Stripe, so its last bill can't be sent", {
    key: periods[0]?.organizationId,
  });
}

/**
 * Each ended month goes to the card of its own plan, whichever news woke us: a company can have changed cards the day
 * before.
 */
async function billEndedPeriods(organizationId: string): Promise<void> {
  const periods = await listPeriodsToBill(organizationId);
  const plans = Map.groupBy(periods, ({ subscriptionId }) => subscriptionId);

  const rows = await db.query.subscriptions.findMany({
    columns: { id: true, stripeSubscriptionId: true },
    where: { id: { in: [...plans.keys()] } },
  });

  await inTurn(rows, async ({ id, stripeSubscriptionId }) => {
    const payer = await readPayer(
      await stripeClient.subscriptions.retrieve(foundRow(stripeSubscriptionId)),
    );

    if (await isCustomerGone(payer.customerId)) {
      await closeUnbilled(plans.get(id) ?? []);
      return;
    }

    const [first, ...later] = plans.get(id) ?? [];

    if (first) {
      await billPeriod({ ...payer, period: first });
      await Promise.all(later.map((period) => billPeriod({ ...payer, period })));
    }
  });
}

/** The money first: a run that dies here finds the plan still going, and gives nothing back twice. */
async function giveBack(subscription: Stripe.Subscription): Promise<void> {
  await refundMonth({ subscription });

  if (subscription.ended_at === null) {
    await cancelNow(subscription.id);
  }
}

/**
 * A card whose days another plan took, or closing did, is over here whatever Stripe says, and we owe Stripe to cancel
 * it. Every event and the hourly run ask, until it answers. One that never opened anything gives back what it cost, whenever that
 * was paid and whether it still runs. True when it canceled one now.
 */
async function endTaken({ card, isUnused, subscription }: SavedSubscription): Promise<boolean> {
  if (!card?.isOver || !card.isTaken) {
    return false;
  }

  if (isUnused) {
    await refundMonth({ subscription });
  }

  if (subscription.ended_at !== null) {
    return false;
  }

  await cancelNow(subscription.id);

  if (isUnused) {
    reportFailure("A company paid by card beside another plan, so the card's plan was stopped", {
      tags: { "stripe.subscription": subscription.id },
    });
  }

  return true;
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
async function syncOne(subscriptionId: string): Promise<void> {
  const found = await saveCompanySubscription(subscriptionId);

  if (!found) {
    return;
  }

  if (found.organizationId === null) {
    await giveBack(found.subscription);

    reportFailure("Somebody paid for a company we can't place, so it was canceled and given back", {
      tags: { "stripe.subscription": subscriptionId },
    });

    return;
  }

  const lostAt = await findLostAt(found.organizationId);

  // What a card that never had a day cost goes back whether or not they still have their page.
  const changed =
    (await endTaken(found)) || (lostAt !== null && (await endPlan(found.subscription)));

  const saved = changed ? await saveCompanySubscription(subscriptionId) : found;

  if (!saved?.organizationId) {
    return;
  }

  await billEndedPeriods(saved.organizationId);
  const customerId = getStripeId(saved.subscription.customer);

  if (customerId) {
    await endCeilingOncePaid({ customerId, organizationId: saved.organizationId });
  }

  await letWaitingIn(saved.organizationId);

  if (lostAt) {
    await refundMonth({ paidAfter: lostAt, subscription: saved.subscription });
  }
}

/** Theirs that still run or have a month to bill, and the newest one, the oldest first. */
async function listOwn(customer: string): Promise<Stripe.Subscription[]> {
  const [{ data }, unbilled] = await Promise.all([
    stripeClient.subscriptions.list({ customer, status: "all" }),
    db.query.subscriptions.findMany({
      columns: { stripeSubscriptionId: true },
      where: { brandPeriods: { billedAt: { isNull: true } }, stripeCustomerId: customer },
    }),
  ]);

  const waiting = new Set(unbilled.map(({ stripeSubscriptionId }) => stripeSubscriptionId));

  const own = data
    .filter((subscription) => readCompanyId(subscription) !== null)
    .toSorted((a, b) => a.created - b.created || a.id.localeCompare(b.id));

  return own.filter(
    ({ ended_at: endedAt, id }, index) =>
      endedAt === null || waiting.has(id) || index === own.length - 1,
  );
}

async function syncAll(customer: string): Promise<void> {
  // One at a time: each closes periods the next one reads.
  for (const { id } of await listOwn(customer)) {
    // oxlint-disable-next-line no-await-in-loop -- Two subscriptions of one company share its bills.
    await syncOne(id);
  }
}

/**
 * What an event or a press is about. Of two paid at once the first one stays, so the news of one we don't know yet
 * has us read all of theirs, the oldest first, before anything is used on it.
 */
export async function syncCompanySubscription(stripeSubscriptionId: string): Promise<void> {
  const known = await db.$count(
    tables.subscriptions,
    matching.subscriptions({ provider: "stripe", stripeSubscriptionId }),
  );

  if (known === 0) {
    const subscription = await stripeClient.subscriptions.retrieve(stripeSubscriptionId);
    const customer = getStripeId(subscription.customer);

    if (readCompanyId(subscription) && customer) {
      await syncAll(customer);
    }
  }

  await syncOne(stripeSubscriptionId);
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

  await cancelNow(subscription.id);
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

  // The last bill of a plan that ended is on an invoice that names no plan.
  if (event.data.object.object === "invoice" && event.data.object.id) {
    const organizationId = await noteInvoice(event.data.object.id);

    if (organizationId) {
      revalidateCourseContent([getTeamsTag(organizationId)]);
    }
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

  if (company?.stripeCustomerId) {
    const customer = company.stripeCustomerId;
    await expireCheckouts({ customer, organizationId });
    await syncAll(customer);
    // One of a customer it had before is still theirs.
    await billEndedPeriods(organizationId);
    await checkUnpaid({ customer, organizationId });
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
