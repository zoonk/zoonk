import { getFeatureNames } from "@/components/marketing/marketing-names";
import { PageStartMark } from "@/components/public/page-start";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { CurrentPageLoginLink } from "@zoonk/learner-web/components/current-page-login-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { PlanNextStep } from "./for-viewer";
import {
  PLAN_CARD_CLASS,
  PLAN_CARD_ROWS_CLASS,
  PLAN_NAME_ROW_CLASS,
  PLAN_PRICE_CLASS,
  PlanIncludes,
  PlanPrice,
} from "./plan-includes";
import { PLAN_ACTION_NOTE_CLASS, PLUS_CTA_CLASS } from "./plus-cta";
import { type PlusViewerState } from "./plus-plan";
import { getPlanSummaries } from "./pricing-words";
import { getStudyBuddyAllowance } from "./study-buddy-allowance";

const FREE_PLAN_ID = "free-plan";

export async function FreePlanAction({ viewerState }: { viewerState: PlusViewerState }) {
  const t = await getExtracted();

  if (viewerState.status === "visitor") {
    return (
      <Link
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), PLUS_CTA_CLASS)}
        href="/start"
      >
        <PageStartMark />
        {t("Build my plan")}
      </Link>
    );
  }

  if (viewerState.status === "guest") {
    return (
      <CurrentPageLoginLink
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), PLUS_CTA_CLASS)}
      >
        {t("Create a free account")}
      </CurrentPageLoginLink>
    );
  }

  return (
    <p className="text-muted-foreground flex min-h-11 items-center justify-center text-center text-sm font-medium text-balance">
      {viewerState.status === "free"
        ? t({
            description:
              "On the Free card, for a learner who doesn't have Plus: it tells them this card is what they have today. Don't call it a “plan” or use your language's word for the learner's study plan.",
            message: "What you have now",
          })
        : t({
            description:
              "On the Free card, in the button's place, for a learner who has Plus: everything listed on this card is part of what they already have.",
            message: "Included in Plus",
          })}
    </p>
  );
}

/** What a free account includes, in the order its card lists it. */
export async function getFreePlanItems() {
  const [t, summaries, features] = await Promise.all([
    getExtracted(),
    getPlanSummaries(),
    getFeatureNames(),
  ]);

  const limits = getFreePlanLimits();

  const studyBuddy = await getStudyBuddyAllowance({
    per30Days: limits.tutorMessagesPer30Days,
    perDay: limits.tutorMessagesPerDay,
  });

  return {
    items: [
      { id: "plan", text: t("A study plan for your goal") },
      { id: "buddy", text: studyBuddy },
      { id: "calls", text: features["conversation-practice"].name },
    ],
    summary: summaries.free.summary,
  };
}

export async function FreePlan({
  currency,
  viewerState,
}: {
  currency: string | null;
  viewerState?: PlusViewerState;
}) {
  const [t, locale, summaries, includes] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanSummaries(),
    getFreePlanItems(),
  ]);

  return (
    <section
      aria-labelledby={FREE_PLAN_ID}
      className={cn(SURFACE_CLASS, PLAN_CARD_CLASS, PLAN_CARD_ROWS_CLASS)}
    >
      <div className={PLAN_NAME_ROW_CLASS}>
        <h2 className="text-section" id={FREE_PLAN_ID}>
          {summaries.free.name}
        </h2>
      </div>

      <div className={PLAN_PRICE_CLASS}>
        {currency && <PlanPrice amount={formatPrice(0, currency, locale)} />}
      </div>

      <PlanNextStep
        render={(reader) => (
          <>
            <PageStartMark />
            <FreePlanAction viewerState={reader} />

            {(reader.status === "visitor" || reader.status === "guest") && (
              <p className={PLAN_ACTION_NOTE_CLASS}>{t("No card needed.")}</p>
            )}
          </>
        )}
        viewerState={viewerState}
      />

      <div className="mt-6 border-t pt-5">
        <PlanIncludes items={includes.items} summary={includes.summary} />
      </div>
    </section>
  );
}
