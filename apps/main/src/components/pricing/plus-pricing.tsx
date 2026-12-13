import { PublicQuestions } from "@/components/public/public-questions";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type PriceInfo } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { FreePlan } from "./free-plan";
import { PLAN_CARD_CLASS } from "./plan-includes";
import { type BillingPeriod, PlusPlan, type PlusViewerState } from "./plus-plan";
import { PlusQuestionItems, PlusQuestions } from "./plus-questions";

export async function getPlusPricingMetadata(): Promise<Pick<Metadata, "description" | "title">> {
  const t = await getExtracted();

  return {
    description: t(
      "Zoonk is free for {lessons, plural, one {# lesson} other {# lessons}} a month. Zoonk Plus has no monthly limit and adds timed mock exams and more help whenever you're stuck. Pay monthly or yearly, cancel anytime.",
      { lessons: getFreePlanLimits().lessonsPer30Days ?? 0 },
    ),
    // Absolute: the name is already in it.
    title: { absolute: t("Zoonk pricing: Free and Plus") },
  };
}

/** Side by side once each card fits its name and the billing switch on one row (`@3xl` in `plan-includes`). */
const PLAN_CARDS_CLASS = "grid gap-4 @3xl:grid-cols-2";

const PLUS_PRICING_CLASS = "@container flex max-w-5xl flex-col gap-7";

const PRICING_QUESTIONS_ID = "pricing-questions";

function PlanCardSkeleton() {
  return (
    <div className={cn(SURFACE_CLASS, PLAN_CARD_CLASS, "gap-4")}>
      <Skeleton className="h-6 w-16" />
      <Skeleton className="h-11 w-24" />
      <Skeleton className="h-11 w-full rounded-lg" />
      <div className="flex flex-col gap-3 border-t pt-5">
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    </div>
  );
}

export function PricingQuestions() {
  return (
    <PublicQuestions id={PRICING_QUESTIONS_ID}>
      <PlusQuestionItems firstOpen />
    </PublicQuestions>
  );
}

/** `current` is the Free plan the learner is on, drawn with what's left of it: it leads, in the $0 card's place. */
export function PlusPricing({
  current,
  defaultPeriod,
  monthlyPrice,
  viewerState,
  yearlyPrice,
}: {
  current?: ReactNode;
  defaultPeriod?: BillingPeriod;
  monthlyPrice: PriceInfo | null;
  viewerState: PlusViewerState;
  yearlyPrice: PriceInfo | null;
}) {
  const currency = (monthlyPrice ?? yearlyPrice)?.currency ?? null;

  return (
    <div className={PLUS_PRICING_CLASS}>
      <div className={PLAN_CARDS_CLASS}>
        {current}

        <PlusPlan
          billingSwitch="subscription-billing"
          defaultPeriod={defaultPeriod}
          monthlyPrice={monthlyPrice}
          viewerState={viewerState}
          yearlyPrice={yearlyPrice}
        />

        {!current && <FreePlan currency={currency} viewerState={viewerState} />}
      </div>

      <PlusQuestions
        className="@3xl:grid @3xl:grid-cols-2 @3xl:items-baseline @3xl:gap-4"
        viewerState={viewerState}
      />
    </div>
  );
}

export function PlusPricingSkeleton() {
  return (
    <div aria-hidden="true" className={PLUS_PRICING_CLASS}>
      <div className={PLAN_CARDS_CLASS}>
        <PlanCardSkeleton />
        <PlanCardSkeleton />
      </div>
    </div>
  );
}
