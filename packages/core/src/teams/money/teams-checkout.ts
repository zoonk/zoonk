import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { cancelNow } from "../../brands/billing/_utils/ask-stripe-once";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { getPortalConfigurationId } from "../../brands/billing/_utils/portal-configuration";
import { type BillingPressAnswer } from "../../brands/billing/billing-ask";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { readLastCheckout, settleUnsavedCheckout } from "../../brands/billing/settle-checkout";
import { findLivePlan } from "../../companies/money/find-live-plan";
import { ensureRate } from "../../companies/money/month-money";
import { type Card, findCard } from "../../contracts/card";
import { readPlans } from "../../contracts/read-plans";
import { getTeamsUrl } from "../teams-url";
import { listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { PERSON_CENTS_KEY } from "./_utils/teams-plan";
import { PAID_PARAM, getBillingPath, getOwnPagePath } from "./billing-paths";

export type Checkout = {
  email: string;
  locale: string;
  organizationId: string;
  page?: string;
  words: string;
};

const GONE = { problem: "gone", status: "refused" } as const;
const SUBSCRIBED = { problem: "alreadySubscribed", status: "refused" } as const;

/** The one that's on, or that a failed payment closed. One a contract or Stripe ended can't be changed. */
async function findCardPlan(organizationId: string): Promise<Card | null> {
  const now = new Date();
  const { cards } = await readPlans({ now, organizationIds: [organizationId], product: "teams" });
  const card = findCard(cards);
  return card?.endedAt ? null : card;
}

/** Under the bill's lock, so two tabs make one customer. */
async function ensureCustomer({ email, organizationId }: Checkout): Promise<string> {
  return db.transaction(
    async (tx) => {
      await lockBill(tx, organizationId);

      const { name, stripeCustomerId } = foundRow(
        await tx.query.organizations.findFirst({
          columns: { name: true, stripeCustomerId: true },
          where: { id: organizationId },
        }),
      );

      if (stripeCustomerId) {
        return stripeCustomerId;
      }

      const { id } = await stripeClient.customers.create(
        {
          email,
          metadata: { customerType: "organization", kind: COMPANY_KIND, organizationId },
          name,
        },
        { idempotencyKey: `teams-customer-${organizationId}` },
      );

      foundRow(
        await tx
          .update(tables.organizations)
          .set({ stripeCustomerId: id })
          .where(eq(tables.organizations.id, organizationId))
          .returning({ id: tables.organizations.id }),
      );

      return id;
    },
    { timeoutMs: 30_000 },
  );
}

/** Null for a company that can't start paying now: it closed, or we have no price or no rate for its currency. */
async function findPayingTerms(organizationId: string) {
  const [company] = await listTeamsBillSettings(db, [organizationId]);

  if (!company || company.closedAt || readAiPrice() === null) {
    return null;
  }

  const asked = company.currency ?? getBillCurrency(company.country);
  const currency = BILL_CURRENCIES.find((code) => code === asked);

  return currency && (await ensureRate(currency))
    ? { address: company.address, currency, personCents: TEAM_PRICES[currency].person }
    : null;
}

/**
 * The only place a company of Teams starts paying by card. The plan itself is free: its people and its AI are lines
 * we add when each month closes. One checkout at a time, so two tabs can't pay twice, and none beside a plan.
 */
export async function openTeamsCheckout(asked: Checkout): Promise<BillingPressAnswer> {
  const { locale, organizationId, page, words } = asked;
  const terms = await findPayingTerms(organizationId);
  // Read once, and before our own plan: one paid at any moment from here is seen in one of the two,
  // or answers the same key, so nobody gets a second page to pay on.
  const latest = await readLastCheckout(organizationId);

  if (!terms) {
    return { problem: "unavailable", status: "refused" };
  }

  // Paid in another tab, before Stripe's event reached us: a second checkout would make a second plan.
  const hasSettled = await settleUnsavedCheckout(organizationId, latest);

  const [card, live] = await Promise.all([
    findCardPlan(organizationId),
    findLivePlan(db, { now: new Date(), organizationId, product: "teams" }),
  ]);

  // A contract is a plan too, and our team is who ends one. A card that ended today is on until midnight, and
  // another one starts tomorrow.
  if (hasSettled || live?.provider === "zoonk" || (live && card)) {
    return SUBSCRIBED;
  }

  // Its card failed and closed the plan: another plan wouldn't pay for that month, and a new card does.
  if (card) {
    return openTeamsPortal(organizationId);
  }

  const customer = await ensureCustomer(asked);

  if (latest?.status === "open" && latest.url) {
    return { returnTo: latest.url, status: "done" };
  }

  const back = new URL(
    getTeamsUrl(page ? getOwnPagePath(terms.address, page) : getBillingPath(terms.address)),
  );

  const paid = new URL(back);
  paid.searchParams.set(PAID_PARAM, "1");

  const metadata = {
    [PERSON_CENTS_KEY]: String(terms.personCents),
    kind: COMPANY_KIND,
    organizationId,
  };

  const session = await stripeClient.checkout.sessions.create(
    {
      adaptive_pricing: { enabled: false },
      // A boleto leaves the plan unpaid for days each month, and our account has no Pix.
      allowed_payment_method_types: ["card"],
      cancel_url: back.href,
      currency: terms.currency,
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [
        {
          price_data: {
            currency: terms.currency,
            // Under the "$0.00 per month" Stripe shows in its largest words, so nobody thinks it's free.
            product_data: { description: words, name: "Zoonk for Teams" },
            recurring: { interval: "month" },
            unit_amount: 0,
          },
          quantity: 1,
        },
      ],
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Stripe names the locales it has, and falls back to the browser's for another.
      locale: locale as "auto",
      metadata,
      mode: "subscription",
      subscription_data: { billing_mode: { type: "flexible" }, metadata },
      success_url: paid.href,
      tax_id_collection: { enabled: true },
    },
    { idempotencyKey: `teams-checkout-${customer}-${latest?.id ?? "first"}` },
  );

  if (!session.url) {
    throw new Error(`Checkout ${session.id} has no page to open`);
  }

  return { returnTo: session.url, status: "done" };
}

export async function cancelTeamsPlan(organizationId: string): Promise<BillingPressAnswer> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId) {
    return GONE;
  }

  await stripeClient.subscriptions.update(plan.stripeSubscriptionId, {
    cancel_at_period_end: true,
  });

  await syncCompanySubscription(plan.stripeSubscriptionId);
  return { status: "done" };
}

/** Today, because the company is closing. Its last bill is for the days so far. */
export async function endTeamsCard(organizationId: string): Promise<BillingPressAnswer> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId) {
    return GONE;
  }

  await cancelNow(plan.stripeSubscriptionId);
  await syncCompanySubscription(plan.stripeSubscriptionId);
  return { status: "done" };
}

export async function resumeTeamsPlan(organizationId: string): Promise<BillingPressAnswer> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId || !plan.cancelAtPeriodEnd) {
    return GONE;
  }

  await stripeClient.subscriptions.update(plan.stripeSubscriptionId, {
    cancel_at_period_end: false,
  });

  await syncCompanySubscription(plan.stripeSubscriptionId);
  return { status: "done" };
}

export async function openTeamsPortal(organizationId: string): Promise<BillingPressAnswer> {
  const [[company], organization] = await Promise.all([
    listTeamsBillSettings(db, [organizationId]),
    db.query.organizations.findFirst({
      columns: { stripeCustomerId: true },
      where: { id: organizationId },
    }),
  ]);

  if (!company || !organization?.stripeCustomerId) {
    return GONE;
  }

  const session = await stripeClient.billingPortal.sessions.create({
    configuration: await getPortalConfigurationId(),
    customer: organization.stripeCustomerId,
    return_url: getTeamsUrl(getBillingPath(company.address)),
  });

  return { returnTo: session.url, status: "done" };
}
