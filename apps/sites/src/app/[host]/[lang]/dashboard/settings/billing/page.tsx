import {
  ManagePlan,
  SubscribeBar,
  UpdatePaymentBar,
} from "@/components/dashboard/billing/billing-actions";
import { ConfirmingPayment } from "@/components/dashboard/billing/confirming-payment";
import { InvoiceList } from "@/components/dashboard/billing/invoice-list";
import { LimitReached } from "@/components/dashboard/billing/limit-reached";
import { LimitSetting } from "@/components/dashboard/billing/limit-setting";
import { MonthLines, MonthTotal } from "@/components/dashboard/billing/month-bill";
import { PaymentFailed } from "@/components/dashboard/billing/payment-failed";
import { PlanTerms } from "@/components/dashboard/billing/plan-terms";
import { PublicAddress } from "@/components/dashboard/billing/public-address";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getViewerDay } from "@/lib/viewer-day";
import { isCheckoutUnsaved } from "@zoonk/core/brands/billing/confirm-checkout";
import { getCompanyBill } from "@zoonk/core/brands/billing/get-company-bill";
import { CHECKOUT_PARAM } from "@zoonk/core/brands/sites/dashboard-paths";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlanPrices } from "@zoonk/learner-web/brands/plan-prices";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Bill = Extract<Awaited<ReturnType<typeof getCompanyBill>>, { status: "ready" }>;

async function Confirming() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Confirming your payment")}>
      <ConfirmingPayment />
    </SettingsPage>
  );
}

async function NotSubscribed() {
  const t = await getExtracted();

  return (
    <SettingsPage bar={<SubscribeBar />} title={t("Your customers learn for free")}>
      <PlanPrices />
      <PlanTerms />
    </SettingsPage>
  );
}

async function Canceled() {
  const [t, { company }] = await Promise.all([
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <SettingsPage bar={<SubscribeBar />} className="gap-9" title={t("Subscription canceled")}>
      <PublicAddress address={`${company.slug}.zoonk.app`} />
      <Suspense fallback={null}>
        <InvoiceList />
      </Suspense>
      <PageSection>
        <PageSectionTitle>{t("If you subscribe again")}</PageSectionTitle>
        <PlanPrices />
        <PlanTerms />
      </PageSection>
    </SettingsPage>
  );
}

async function PastDue({ month, sponsorEndsAt }: Pick<Bill, "month"> & { sponsorEndsAt: string }) {
  const t = await getExtracted();

  return (
    <SettingsPage bar={<UpdatePaymentBar />} className="gap-9" title={t("Billing")}>
      <PaymentFailed sponsorEndsAt={sponsorEndsAt} />
      {month && (
        <>
          <MonthTotal month={month} />
          <MonthLines month={month} />
        </>
      )}
      <Suspense fallback={null}>
        <InvoiceList />
      </Suspense>
    </SettingsPage>
  );
}

async function Subscribed({ month, plan }: Pick<Bill, "month" | "plan">) {
  const [t, day] = await Promise.all([getExtracted(), getViewerDay()]);
  const endsAt = plan.status === "canceling" ? new Date(plan.endsAt) : null;

  return (
    <SettingsPage bar={endsAt && <SubscribeBar resumes />} className="gap-9" title={t("Billing")}>
      {endsAt && (
        <p className="text-sm">
          {t(
            "Your subscription ends on {date}. Then new lessons use each learner’s own Zoonk plan.",
            { date: day(endsAt, { dateStyle: "medium" }) },
          )}
        </p>
      )}
      {month && (
        <>
          <MonthTotal month={month} />
          {month.limitReached && (
            <LimitReached
              key={`full-${month.limitCents}`}
              limitCents={month.limitCents}
              waiting={month.waiting}
            />
          )}
          <MonthLines month={month} />
          {!month.limitReached && (
            <LimitSetting key={month.limitCents} limitCents={month.limitCents} />
          )}
        </>
      )}
      <ManagePlan canCancel={!endsAt} />
      <Suspense fallback={null}>
        <InvoiceList />
      </Suspense>
    </SettingsPage>
  );
}

type Props = Pick<PageProps<"/[host]/[lang]/dashboard/settings/billing">, "searchParams">;

async function Billing({ searchParams }: Props) {
  const [bill, search] = await Promise.all([getCompanyBill(), searchParams]);
  const { month, plan } = readyOrMissing(bill);
  const isUnpaid = plan.status === "none" || plan.status === "canceled";

  // Someone who just paid is never asked to pay again, whether or not Stripe answers now.
  if (isUnpaid && (CHECKOUT_PARAM in search || (await isCheckoutUnsaved()))) {
    return <Confirming />;
  }

  if (plan.status === "none") {
    return <NotSubscribed />;
  }

  if (plan.status === "canceled") {
    return <Canceled />;
  }

  return plan.status === "pastDue" ? (
    <PastDue month={month} sponsorEndsAt={plan.sponsorEndsAt} />
  ) : (
    <Subscribed month={month} plan={plan} />
  );
}

async function BillingSkeleton() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Billing")}>
      <RowsSkeleton />
    </SettingsPage>
  );
}

export default function BillingPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}
