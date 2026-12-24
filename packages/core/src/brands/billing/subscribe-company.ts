import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { getBrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { type Subscription, prisma } from "@zoonk/db";
import { z } from "zod";
import { findLivePlan } from "../../companies/money/find-live-plan";
import { type BrandActor } from "../_utils/brand-actor";
import { type BrandActionResult, defineBrandAction } from "../approvals/define-brand-action";
import { OWN_DOMAIN } from "../pages/address";
import { CHECKOUT_PARAM, DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { changeTeam } from "../team/lock-team";
import { readAiPrice } from "./_utils/ai-price";
import { ensureCompanyCustomer } from "./_utils/company-customer";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { getCompanyPriceId } from "./_utils/company-price";
import { syncCompanySubscription } from "./handle-company-event";
import { settleUnsavedCheckout } from "./settle-checkout";

function findLiveSubscription(organizationId: string): Promise<Subscription | null> {
  return prisma.subscription.findFirst({
    orderBy: { id: "desc" },
    where: {
      endedAt: null,
      plan: COMPANY_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
    },
  });
}

/** Our team agreed on the plan, so there's nothing to pay here. */
async function hasContract(organizationId: string): Promise<boolean> {
  const plan = await findLivePlan(prisma, {
    now: new Date(),
    organizationId,
    planName: COMPANY_PLAN.name,
  });

  return plan?.provider === "zoonk";
}

function isEnding(subscription: Subscription): boolean {
  return subscription.cancelAtPeriodEnd === true || subscription.cancelAt !== null;
}

/** Turns the plan back on for a company that canceled and whose paid month still runs. */
async function resume(subscription: Subscription): Promise<BrandActionResult> {
  if (!subscription.stripeSubscriptionId) {
    return { problem: "gone", status: "refused" };
  }

  await stripeClient.subscriptions.update(
    subscription.stripeSubscriptionId,
    subscription.cancelAt && !subscription.cancelAtPeriodEnd
      ? { cancel_at: "" }
      : { cancel_at_period_end: false },
  );

  await syncCompanySubscription(subscription.stripeSubscriptionId);
  return { status: "done" };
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
async function openCheckout(actor: BrandActor): Promise<BrandActionResult> {
  const { organizationId, slug, userId } = actor;

  const [user, { domain }, price] = await Promise.all([
    prisma.user.findUniqueOrThrow({ select: { email: true }, where: { id: userId } }),
    prisma.organization.findUniqueOrThrow({
      select: { domain: true },
      where: { id: organizationId },
    }),
    getCompanyPriceId(),
  ]);

  const owned = await changeTeam(actor, async (tx) => ({
    customer: await ensureCompanyCustomer(tx, { email: user.email, organizationId }),
    status: "ready" as const,
  }));

  if (owned.status === "refused") {
    return owned;
  }

  const { customer } = owned;
  const { data } = await stripeClient.checkout.sessions.list({ customer, limit: 1 });
  const [latest] = data;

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

export const subscribeCompany = defineBrandAction({
  input: z.strictObject({}),
  async read({ organizationId }) {
    const live = await findLiveSubscription(organizationId);

    if ((live && !isEnding(live)) || (await hasContract(organizationId))) {
      return { problem: "alreadySubscribed", status: "refused" };
    }

    return readAiPrice() === null
      ? { problem: "unavailable", status: "refused" }
      : { details: { prices: getBrandAmounts(), resumes: live !== null }, status: "ready" };
  },
  returnPath: DASHBOARD_PATHS.billing,
  role: "owner",
  async run(actor) {
    const live = await findLiveSubscription(actor.organizationId);

    if (live) {
      return isEnding(live) ? resume(live) : { problem: "alreadySubscribed", status: "refused" };
    }

    if (await hasContract(actor.organizationId)) {
      return { problem: "alreadySubscribed", status: "refused" };
    }

    if (readAiPrice() === null) {
      return { problem: "unavailable", status: "refused" };
    }

    // Paid in another tab, before Stripe's event reached us: a second checkout would charge twice.
    return (await settleUnsavedCheckout(actor.organizationId))
      ? { problem: "alreadySubscribed", status: "refused" }
      : openCheckout(actor);
  },
});

export const cancelCompanyPlan = defineBrandAction({
  input: z.strictObject({}),
  async read({ organizationId }) {
    const live = await findLiveSubscription(organizationId);

    return live && !isEnding(live) && live.periodEnd
      ? { details: { endsAt: live.periodEnd.toISOString() }, status: "ready" }
      : { problem: "gone", status: "refused" };
  },
  returnPath: DASHBOARD_PATHS.billing,
  role: "owner",
  async run({ organizationId }) {
    const live = await findLiveSubscription(organizationId);

    if (!live?.stripeSubscriptionId || isEnding(live)) {
      return { problem: "gone", status: "refused" };
    }

    await stripeClient.subscriptions.update(live.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });

    await syncCompanySubscription(live.stripeSubscriptionId);
    return { status: "done" };
  },
});
