import { AiCeiling } from "@/components/billing/ai-ceiling";
import { MonthLines, PastBills } from "@/components/billing/bill-lines";
import { ConfirmingPayment } from "@/components/billing/confirming-payment";
import { MonthTotal } from "@/components/billing/month-total";
import { PlanActions } from "@/components/billing/plan-actions";
import { Agreed, PlanNotice } from "@/components/billing/plan-notice";
import { AddCardButton, OfferLines } from "@/components/billing/start-paying";
import { OpenAgainButton } from "@/components/data/closing";
import { getBill, getBillPages, getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getClosing } from "@/lib/reads";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings/billing">;

/** With one person there's nothing to pay. */
const SMALLEST_TEAM = 2;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Plan and bills") };
}

function BillSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-14 w-40" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

/** One person pays nothing, so the page says what a team would cost. */
async function TeamPrice({ params }: Pick<Props, "params">) {
  const [{ company }, offer] = await Promise.all([params, getOffer(params)]);

  return (
    <OfferLines company={company} offer={offer} people={Math.max(offer.people, SMALLEST_TEAM)} />
  );
}

async function AddCardBar({ params }: Pick<Props, "params">) {
  const [{ company }, offer] = await Promise.all([params, getOffer(params)]);

  return (
    <BottomBar>
      <BottomBarActions>
        <AddCardButton company={company} offer={offer} />
      </BottomBarActions>
    </BottomBar>
  );
}

async function Bills({
  bills,
  params,
}: Pick<Props, "params"> & { bills: Awaited<ReturnType<typeof getBill>>["bills"] }) {
  const { company } = await params;
  const pages = await getBillPages(company);
  return <PastBills bills={bills} pages={pages} />;
}

async function Bill({ params, searchParams }: Props) {
  const { company } = await params;

  const [t, bill, { closedAt }, search] = await Promise.all([
    getExtracted(),
    getBill(params),
    getClosing(company),
    searchParams,
  ]);

  const { bills, currency, month, plan } = bill;
  // One amount for everybody, paid when it was agreed, has no month to add up.
  const isOnePrice = plan.kind === "contract" && plan.unit === "everyone";
  const isOffered = plan.kind === "none" && closedAt === null;

  if (plan.kind === "none" && search[PAID_PARAM]) {
    return <ConfirmingPayment company={company} />;
  }

  return (
    <div className="flex flex-col gap-10">
      {isOffered && <TeamPrice params={params} />}
      {closedAt && (
        <div className="flex flex-col items-start gap-5">
          <p className="text-title text-balance">{t("This company is closed")}</p>
          <OpenAgainButton company={company} />
        </div>
      )}
      {plan.kind !== "none" && (
        <>
          <PlanNotice company={company} plan={plan} />
          {bill.ceiling && <AiCeiling ceiling={bill.ceiling} />}
          {month && (
            <>
              {!isOnePrice && (
                <MonthTotal
                  cents={month.totalCents}
                  currency={month.currency}
                  startsAt={month.startsAt}
                />
              )}
              <MonthLines company={company} month={month} />
            </>
          )}
        </>
      )}
      {plan.kind === "contract" && (
        <PageSection>
          <PageSectionTitle>{t("What was agreed")}</PageSectionTitle>
          <Agreed currency={currency} plan={plan} />
        </PageSection>
      )}
      {bills.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Bills")}</PageSectionTitle>
          <Suspense fallback={<PastBills bills={bills} pages={new Map()} />}>
            <Bills bills={bills} params={params} />
          </Suspense>
        </PageSection>
      )}
      {plan.kind === "card" && month && (
        <PlanActions company={company} monthEndsAt={month.endsAt} plan={plan} />
      )}
      {isOffered && <AddCardBar params={params} />}
    </div>
  );
}

async function Back({ children, params }: { children: React.ReactNode } & Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/settings"), label: t("Settings") }}
      measure="column"
      title={t("Plan and bills")}
    >
      {children}
    </PlaceChildPage>
  );
}

export default function BillingPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <Back params={params}>
        <Suspense fallback={<BillSkeleton />}>
          <Bill params={params} searchParams={searchParams} />
        </Suspense>
      </Back>
    </Suspense>
  );
}
