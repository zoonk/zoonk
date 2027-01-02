import { AiCeiling } from "@/components/billing/ai-ceiling";
import { MonthLines, PastBills } from "@/components/billing/bill-lines";
import { ConfirmingPayment } from "@/components/billing/confirming-payment";
import { countOnPlan } from "@/components/billing/count-on-plan";
import { isCardFailed } from "@/components/billing/is-card-failed";
import { MonthTotal } from "@/components/billing/month-total";
import { PlanActions } from "@/components/billing/plan-actions";
import { Agreed, PlanNotice } from "@/components/billing/plan-notice";
import { AddCardButton, OfferLines } from "@/components/billing/start-paying";
import { WhoSeesBills } from "@/components/billing/who-sees-bills";
import { OpenAgainButton } from "@/components/data/closing";
import { SettingsPage } from "@/components/settings/settings-page";
import { getBill, getOffer } from "@/lib/billing";
import { getClosing } from "@/lib/reads";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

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

/** Whoever agreed on a plan with us isn't sold another. On a card's last day the next one is, and starts tomorrow. */
const isForSale = (plan: Awaited<ReturnType<typeof getBill>>["plan"]) =>
  !plan.next && (plan.kind === "none" || (plan.kind === "card" && plan.isLastDay));

async function Bill({ params, searchParams }: Props) {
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
    <>
      {closedAt && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="font-medium">{t("This company is closed")}</p>
          <OpenAgainButton company={company} size="lg" />
        </div>
      )}
      <PlanNotice bills={bills} company={company} currency={currency} plan={plan} />
      {bill.ceiling && <AiCeiling ceiling={bill.ceiling} />}
      {month && (
        <>
          {!isOnePrice && (
            <MonthTotal
              cents={month.totalCents}
              currency={month.currency}
              isQuiet={isCardFailed(plan)}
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
          <PastBills bills={bills} company={company} received={received} />
        </PageSection>
      )}
      {plan.kind === "card" && !plan.isLastDay && <PlanActions company={company} plan={plan} />}
      {isOffered && <AddCardBar params={params} />}
    </>
  );
}

export default async function BillingPage({ params, searchParams }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      isForAnybody
      params={params}
      pending={<BillSkeleton />}
      render={(company) =>
        company.role === "owns" ? (
          <Bill params={params} searchParams={searchParams} />
        ) : (
          <WhoSeesBills company={company} />
        )
      }
      title={t("Plan and bills")}
    />
  );
}
