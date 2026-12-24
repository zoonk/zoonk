import { BILLING_PERIOD_PARAM, readBillingPeriod } from "@/components/pricing/plus-plan";
import { PlusPricing } from "@/components/pricing/plus-pricing";
import { getCurrentPlusSubscription } from "@/data/subscriptions/get-current-plus-subscription";
import { getPlusPrices } from "@/data/subscriptions/get-plus-prices";
import { getRequestBillingCurrency } from "@/data/subscriptions/get-request-billing-currency";
import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getCoveringCompany } from "@zoonk/core/plus/get-covering-company";
import { getWebPlusSubscription } from "@zoonk/core/subscriptions/get-web-plus-subscription";
import { getSession } from "@zoonk/core/users/get-session";
import { Page, PageSection, PageSectionTitle, PageSubtitle } from "@zoonk/learn/_components/page";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
import { getExtracted } from "next-intl/server";
import { CancelPlusButton } from "./cancel-plus-button";
import { CoveredPlan, CurrentPlan } from "./current-plan";
import { FreeAllowance } from "./free-allowance";
import { StripeCheckoutConfirming } from "./stripe-checkout-confirming";
import { StripeCheckoutReturn } from "./stripe-checkout-return";

function getOfferViewer({ hasAccount, hasSession }: { hasAccount: boolean; hasSession: boolean }) {
  if (!hasSession) {
    return "visitor";
  }

  return hasAccount ? "free" : "guest";
}

export async function SubscriptionPlans({
  searchParams,
}: {
  searchParams: PageProps<"/[lang]/subscription">["searchParams"];
}) {
  const [t, query, session, subscription, webSubscription, coveredBy] = await Promise.all([
    getExtracted(),
    searchParams,
    getSession(),
    getCurrentPlusSubscription(),
    getWebPlusSubscription(),
    getCoveringCompany(),
  ]);

  const stripeCheckoutCompleted = query.stripe_checkout === "complete";

  if (subscription) {
    return (
      <>
        <StripeCheckoutReturn stripeCheckoutCompleted={stripeCheckoutCompleted} />
        <CurrentPlan subscription={subscription} webSubscription={webSubscription} />
      </>
    );
  }

  // Guests have a session too, but need an account before they can subscribe.
  const hasAccount = Boolean(session && !session.user.isAnonymous);

  // Back from Stripe before its webhook saved the subscription: never the offer they just paid for.
  if (stripeCheckoutCompleted && hasAccount) {
    return <StripeCheckoutConfirming />;
  }

  if (webSubscription?.status === "ready" && webSubscription.state === "unpaid") {
    return (
      <Page>
        <SectionPageHeader title={t("Subscription")} />

        <PageSection>
          <div className="flex flex-col gap-1">
            <PageSectionTitle>{t("Plus")}</PageSectionTitle>
            <PageSubtitle>{t("Your last renewal payment failed.")}</PageSubtitle>
          </div>
        </PageSection>
        <CancelPlusButton endsNow />
      </Page>
    );
  }

  if (coveredBy) {
    return <CoveredPlan company={coveredBy} />;
  }

  const [prices, allowance] = await Promise.all([
    getRequestBillingCurrency().then((currency) => getPlusPrices(currency)),
    getAllowance(),
  ]);

  return (
    <Page>
      <SectionPageHeader title={t("Subscription")} />

      <PlusPricing
        current={
          hasAccount && allowance?.tier === "free" && <FreeAllowance allowance={allowance} />
        }
        defaultPeriod={readBillingPeriod(query[BILLING_PERIOD_PARAM])}
        monthlyPrice={prices.monthlyPrice}
        viewerState={{ status: getOfferViewer({ hasAccount, hasSession: Boolean(session) }) }}
        yearlyPrice={prices.yearlyPrice}
      />
    </Page>
  );
}
