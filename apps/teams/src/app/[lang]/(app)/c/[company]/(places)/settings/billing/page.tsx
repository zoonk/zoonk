import { CompanyChildPage } from "@/components/app/company-child-page";
import { AiCeiling } from "@/components/billing/ai-ceiling";
import { MonthLines, PastBills } from "@/components/billing/bill-lines";
import { ConfirmingPayment } from "@/components/billing/confirming-payment";
import { MonthTotal } from "@/components/billing/month-total";
import { PlanActions } from "@/components/billing/plan-actions";
import { Agreed, PlanNotice } from "@/components/billing/plan-notice";
import { AddCardButton, OfferLines } from "@/components/billing/start-paying";
import { countOnPlan } from "@/components/billing/count-on-plan";
import { WhoSeesBills } from "@/components/billing/who-sees-bills";
import { OpenAgainButton } from "@/components/data/closing";
import { getBill, getBillPages, getOffer } from "@/lib/billing";
import { getMyCompany } from "@/lib/my-company";
import { getClosing } from "@/lib/reads";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings/billing">;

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

async function TeamPrice({ params }: Pick<Props, "params">) {
  const [{ company }, offer] = await Promise.all([params, getOffer(params)]);

  return <OfferLines company={company} offer={offer} people={countOnPlan(offer)} />;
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
  received,
}: Pick<Props, "params"> & Pick<Awaited<ReturnType<typeof getBill>>, "bills" | "received">) {
  const { company } = await params;
  const pages = await getBillPages(company);
  return <PastBills bills={bills} company={company} pages={pages} received={received} />;
}

/** Whoever agreed on a plan with us isn't sold another. On a card's last day the next one is, and starts tomorrow. */
const isForSale = (plan: Awaited<ReturnType<typeof getBill>>["plan"]) =>
  !plan.next && (plan.kind === "none" || (plan.kind === "card" && plan.isLastDay));

async function Bill({ params, searchParams }: Props) {
  const mine = await getMyCompany(params);

  if (mine && mine.role !== "owns") {
    return <WhoSeesBills company={mine} />;
  }

  const { company } = await params;

  const [t, bill, { closedAt }, search] = await Promise.all([
    getExtracted(),
    getBill(params),
    getClosing(company),
    searchParams,
  ]);

  const { bills, currency, month, plan, received } = bill;
  // One amount for everybody, paid when it was agreed, has no month to add up.
  const isOnePrice = plan.kind === "contract" && plan.unit === "everyone";
  const isOffered = isForSale(plan) && closedAt === null;

  if (plan.kind === "none" && !plan.next && search[PAID_PARAM]) {
    return <ConfirmingPayment company={company} />;
  }

  return (
    <div className="flex flex-col gap-10">
      {closedAt && (
        <div className="flex flex-col items-start gap-5">
          <p className="text-title text-balance">{t("This company is closed")}</p>
          <OpenAgainButton company={company} />
        </div>
      )}
      <PlanNotice company={company} currency={currency} plan={plan} />
      {bill.ceiling && <AiCeiling ceiling={bill.ceiling} />}
      {month && (
        <>
          {!isOnePrice && (
            <MonthTotal
              cents={month.totalCents}
              currency={month.currency}
              startsOn={month.firstDay}
            />
          )}
          <MonthLines company={company} month={month} />
        </>
      )}
      {isOffered && <TeamPrice params={params} />}
      {plan.kind === "contract" && (
        <PageSection>
          <PageSectionTitle>{t("What was agreed")}</PageSectionTitle>
          <Agreed currency={currency} plan={plan} />
        </PageSection>
      )}
      {bills.length + received.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Bills")}</PageSectionTitle>
          <Suspense
            fallback={
              <PastBills bills={bills} company={company} pages={new Map()} received={received} />
            }
          >
            <Bills bills={bills} params={params} received={received} />
          </Suspense>
        </PageSection>
      )}
      {plan.kind === "card" && !plan.isLastDay && <PlanActions company={company} plan={plan} />}
      {isOffered && <AddCardBar params={params} />}
    </div>
  );
}

export default async function BillingPage({ params, searchParams }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Settings"), path: "/settings" }}
      measure="column"
      params={params}
      pending={<BillSkeleton />}
      title={t("Plan and bills")}
    >
      <Bill params={params} searchParams={searchParams} />
    </CompanyChildPage>
  );
}
