import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { type Subscription, db, foundRow } from "@zoonk/db";
import { findLivePlan } from "../../companies/money/find-live-plan";
import { OWN_DOMAIN } from "../pages/address";
import { CHECKOUT_PARAM, DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { changeTeam } from "../team/lock-team";
import { readAiPrice } from "./_utils/ai-price";
import { ensureCompanyCustomer } from "./_utils/company-customer";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { getCompanyPriceId } from "./_utils/company-price";
import { type BillingPress, type BillingPressAnswer } from "./billing-ask";
import { syncCompanySubscription } from "./handle-company-event";
import { readLastCheckout, settleUnsavedCheckout } from "./settle-checkout";

function findLiveSubscription(organizationId: string): Promise<Subscription | null> {
  return db.query.subscriptions
    .findFirst({
      orderBy: { id: "desc" },
      where: {
        endedAt: { isNull: true },
        plan: COMPANY_PLAN.name,
        provider: "stripe",
        referenceId: organizationId,
        status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
      },
    })
    .then((row) => row ?? null);
}

/** Our team agreed on the plan, so there's nothing to pay here. */
async function hasContract(organizationId: string): Promise<boolean> {
  const plan = await findLivePlan(db, { now: new Date(), organizationId, product: "brands" });

  return plan?.provider === "zoonk";
}

function isEnding(subscription: Subscription): boolean {
  return subscription.cancelAtPeriodEnd === true || subscription.cancelAt !== null;
}

/**
 * How Zoonk pays for its own page. Nobody else gets it: Stripe's codes work across our account and
 * take the usage off too, which comes a month after a checkout without a card.
 */
const PAID_BY_CODE = {
  allow_promotion_codes: true,
  payment_method_collection: "if_required",
} as const;

/**
 * One checkout at a time: an open one is used again, and two requests at once ask Stripe with the
 * same key, so a company can't pay twice from two tabs.
 */
async function openCheckout(
  actor: BillingPress,
  latest: Awaited<ReturnType<typeof readLastCheckout>>,
): Promise<BillingPressAnswer> {
  const { organizationId, slug, userId } = actor;

  const [user, { domain }, price] = await Promise.all([
    db.query.users.findFirst({ columns: { email: true }, where: { id: userId } }).then(foundRow),
    db.query.organizations
      .findFirst({ columns: { domain: true }, where: { id: organizationId } })
      .then(foundRow),
    getCompanyPriceId(),
  ]);

  const owned = await changeTeam(actor, async (tx) => ({
    customer: await ensureCompanyCustomer(tx, { email: user.email, organizationId }),
    status: "ready" as const,
  }));

  // They stopped being an owner while this was on its way.
  if (owned.status === "refused") {
    return { problem: "gone", status: "refused" };
  }

  const { customer } = owned;

  if (latest?.status === "open" && latest.url) {
    return { returnTo: latest.url, status: "done" };
  }

  const metadata = { kind: COMPANY_KIND, organizationId };
  const billing = siteUrl({ path: DASHBOARD_PATHS.billing, slug });

  const session = await stripeClient.checkout.sessions.create(
    {
      // Every price we show and every line we add is in dollars, so the plan is charged in them too.
      adaptive_pricing: { enabled: false },
      cancel_url: billing,
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [{ price, quantity: 1 }],
      metadata,
      mode: "subscription",
      subscription_data: { billing_mode: { type: "flexible" }, metadata },
      success_url: siteUrl({ path: `${DASHBOARD_PATHS.billing}?${CHECKOUT_PARAM}=paid`, slug }),
      tax_id_collection: { enabled: true },
      ...(domain === OWN_DOMAIN && PAID_BY_CODE),
    },
    { idempotencyKey: `company-checkout-${customer}-${latest?.id ?? "first"}` },
  );

  if (!session.url) {
    throw new Error(`Checkout ${session.id} has no page to open`);
  }

  return { returnTo: session.url, status: "done" };
}

/** Opens Stripe's page to pay. For the API, which alone needs Stripe for a company. */
export async function startSubscription(person: BillingPress): Promise<BillingPressAnswer> {
  const { organizationId } = person;
  // Read once, and before our own plan: one paid at any moment from here is seen in one of the two,
  // or answers the same key, so nobody gets a second page to pay on.
  const latest = await readLastCheckout(organizationId);
  // Paid already, and nobody told us. One that a contract left no day for is canceled there, and stops nobody after it.
  await settleUnsavedCheckout(organizationId, latest);
  const live = await findLiveSubscription(organizationId);

  if (live) {
    return { problem: isEnding(live) ? "gone" : "alreadySubscribed", status: "refused" };
  }

  if (await hasContract(organizationId)) {
    return { problem: "alreadySubscribed", status: "refused" };
  }

  if (readAiPrice() === null) {
    return { problem: "unavailable", status: "refused" };
  }

  return openCheckout(person, latest);
}

/** Turns the plan back on for a company that canceled and whose paid month still runs. */
export async function resumeSubscription(organizationId: string): Promise<BillingPressAnswer> {
  const live = await findLiveSubscription(organizationId);

  if (
    !live?.stripeSubscriptionId ||
    !isEnding(live) ||
    // The card ended for it, and would charge beside it.
    (await hasContract(organizationId))
  ) {
    return { problem: "gone", status: "refused" };
  }

  await stripeClient.subscriptions.update(
    live.stripeSubscriptionId,
    live.cancelAt && !live.cancelAtPeriodEnd ? { cancel_at: "" } : { cancel_at_period_end: false },
  );

  await syncCompanySubscription(live.stripeSubscriptionId);
  return { status: "done" };
}

/** Keeps the month that's paid. */
export async function endSubscription(organizationId: string): Promise<BillingPressAnswer> {
  const live = await findLiveSubscription(organizationId);

  if (!live?.stripeSubscriptionId || isEnding(live)) {
    return { problem: "gone", status: "refused" };
  }

  await stripeClient.subscriptions.update(live.stripeSubscriptionId, {
    cancel_at_period_end: true,
  });

  await syncCompanySubscription(live.stripeSubscriptionId);
  return { status: "done" };
}
