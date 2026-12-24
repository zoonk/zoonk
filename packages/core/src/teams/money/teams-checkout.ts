import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type Subscription, prisma } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { getPortalConfigurationId } from "../../brands/billing/_utils/portal-configuration";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { settleUnsavedCheckout } from "../../brands/billing/settle-checkout";
import { findLivePlan } from "../../companies/money/find-live-plan";
import { getTeamsUrl } from "../messages/send-messages";
import { listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { PERSON_CENTS_KEY, TEAMS_PLAN } from "./_utils/teams-plan";
import { PAID_PARAM, getBillingPath, getOwnPagePath } from "./billing-paths";

export type Checkout = {
  email: string;
  locale: string;
  organizationId: string;
  /** One of the company's own pages to come back to, after its address: `/send?training=…`. */
  page?: string;
  /** Beside the button on Stripe's page, whose own price says zero: what each person costs. */
  words: string;
};

type Managed = { returnTo: string | null; status: "done" | "refused" };

const REFUSED: Managed = { returnTo: null, status: "refused" };
const DONE: Managed = { returnTo: null, status: "done" };

function findCardPlan(organizationId: string): Promise<Subscription | null> {
  return prisma.subscription.findFirst({
    orderBy: { id: "desc" },
    where: {
      endedAt: null,
      plan: TEAMS_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
    },
  });
}

/** Under the bill's lock, so two tabs make one customer. */
async function ensureCustomer({ email, organizationId }: Checkout): Promise<string> {
  return prisma.$transaction(
    async (tx) => {
      await lockBill(tx, organizationId);

      const { name, stripeCustomerId } = await tx.organization.findUniqueOrThrow({
        select: { name: true, stripeCustomerId: true },
        where: { id: organizationId },
      });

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

      await tx.organization.update({
        data: { stripeCustomerId: id },
        where: { id: organizationId },
      });

      return id;
    },
    { timeout: 30_000 },
  );
}

async function getPlanPriceId(): Promise<string> {
  const { data } = await stripeClient.prices.list({
    active: true,
    lookup_keys: [TEAMS_PLAN.lookupKey],
  });

  const [price] = data;

  if (price?.unit_amount !== 0 || price.recurring?.interval !== "month") {
    throw new Error(`Stripe has no free monthly price under ${TEAMS_PLAN.lookupKey}`);
  }

  return price.id;
}

/** Null for a company that can't start paying now: it closed, or we have no price or no rate for its currency. */
async function findPayingTerms(organizationId: string) {
  const [company] = await listTeamsBillSettings(prisma, [organizationId]);

  if (!company || company.closedAt || readAiPrice() === null) {
    return null;
  }

  const asked = company.currency ?? getBillCurrency(company.country);
  const currency = BILL_CURRENCIES.find((code) => code === asked);

  // A month in another currency can't open without the day's rate.
  const hasRate =
    currency === DEFAULT_CURRENCY ||
    (await prisma.exchangeRate.count({ where: { currency: asked } })) > 0;

  return currency && hasRate
    ? { address: company.address, currency, personCents: TEAM_PRICES[currency].person }
    : null;
}

/**
 * The only place a company of Teams starts paying by card. The plan itself is free: its people and its AI are lines
 * we add when each month closes. One checkout at a time, so two tabs can't pay twice, and none beside a plan.
 */
export async function openTeamsCheckout(asked: Checkout): Promise<Managed> {
  const { locale, organizationId, page, words } = asked;
  const terms = await findPayingTerms(organizationId);

  if (!terms) {
    return REFUSED;
  }

  // Paid in another tab, before Stripe's event reached us: a second checkout would make a second plan.
  if ((await findCardPlan(organizationId)) || (await settleUnsavedCheckout(organizationId))) {
    return REFUSED;
  }

  // A contract is a plan too, and our team is who ends one.
  if (await findLivePlan(prisma, { now: new Date(), organizationId, planName: TEAMS_PLAN.name })) {
    return REFUSED;
  }

  const [customer, price] = await Promise.all([ensureCustomer(asked), getPlanPriceId()]);
  const { data } = await stripeClient.checkout.sessions.list({ customer, limit: 1 });
  const [latest] = data;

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
      custom_text: { submit: { message: words } },
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [{ price, quantity: 1 }],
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

/** At the end of its month, whose people and AI are its last bill. */
export async function cancelTeamsPlan(organizationId: string): Promise<Managed> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId) {
    return REFUSED;
  }

  await stripeClient.subscriptions.update(plan.stripeSubscriptionId, {
    cancel_at_period_end: true,
  });

  await syncCompanySubscription(plan.stripeSubscriptionId);
  return DONE;
}

/** Today, because the company is closing. Its last bill is for the days so far. */
export async function endTeamsCard(organizationId: string): Promise<Managed> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId) {
    return REFUSED;
  }

  await stripeClient.subscriptions.cancel(plan.stripeSubscriptionId, { prorate: false });
  await syncCompanySubscription(plan.stripeSubscriptionId);
  return DONE;
}

/** Changed their mind while the month they canceled still runs. */
export async function resumeTeamsPlan(organizationId: string): Promise<Managed> {
  const plan = await findCardPlan(organizationId);

  if (!plan?.stripeSubscriptionId || !plan.cancelAtPeriodEnd) {
    return REFUSED;
  }

  await stripeClient.subscriptions.update(plan.stripeSubscriptionId, {
    cancel_at_period_end: false,
  });

  await syncCompanySubscription(plan.stripeSubscriptionId);
  return DONE;
}

/** The card, the billing details and every invoice, on Stripe's own page. */
export async function openTeamsPortal(organizationId: string): Promise<Managed> {
  const [[company], organization] = await Promise.all([
    listTeamsBillSettings(prisma, [organizationId]),
    prisma.organization.findUnique({
      select: { stripeCustomerId: true },
      where: { id: organizationId },
    }),
  ]);

  if (!company || !organization?.stripeCustomerId) {
    return REFUSED;
  }

  const session = await stripeClient.billingPortal.sessions.create({
    configuration: await getPortalConfigurationId(),
    customer: organization.stripeCustomerId,
    return_url: getTeamsUrl(getBillingPath(company.address)),
  });

  return { returnTo: session.url, status: "done" };
}
