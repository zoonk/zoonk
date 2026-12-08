import {
  retryGoalRebuildAction,
  setGoalAudienceAction,
} from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import {
  changePlanAction,
  chooseExamOptionAction,
  choosePlanToolsAction,
  decidePlanChangeAction,
  previewPlanChangeAction,
} from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { AuthGate } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { LoginBarLink } from "@/components/login-bar-link";
import { redirect } from "@/i18n/navigation";
import { readRevealedPlan } from "@/lib/goals/revealed-plan";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { getWarmUp } from "@zoonk/core/library/warm-ups/get-warm-up";
import { getSession } from "@zoonk/core/users/get-session";
import { getOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import {
  OnboardingColumn,
  OnboardingDescription,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingPage,
  OnboardingTitle,
} from "@zoonk/learn/onboarding/onboarding-frame";
import { StepsSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { safeAsync } from "@zoonk/utils/error";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { OnboardingNotFound } from "../../_components/onboarding-not-found";
import { StepsClient } from "./steps-client";

type Props = PageProps<"/[lang]/start/[goalId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Your plan") };
}

async function StepsGate({ goalId }: { goalId: string }) {
  const t = await getExtracted();

  return (
    <OnboardingPage backHref="/" barEnd={<LoginBarLink className="lg:hidden" edge="end" />}>
      <OnboardingFrame>
        <OnboardingColumn>
          <OnboardingHeading>
            <OnboardingTitle>{t("Your plan")}</OnboardingTitle>
            <OnboardingDescription>
              {t("What you'll study each day until your goal, and what it covers.")}
            </OnboardingDescription>
          </OnboardingHeading>

          <AuthGate next={`/start/${goalId}`} />
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingPage>
  );
}

function toShownLearner(session: Awaited<ReturnType<typeof getSession>>) {
  return { isGuest: Boolean(session?.user.isAnonymous), userId: session?.user.id ?? "" };
}

/** Kept for the learner's browser, so a link's prefetch draws the steps; each answer expires it. */
async function loadOnboarding({ goalId, lang }: { goalId: string; lang: string }) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getGoalsCacheTag(session.user.id), getLearningProfileCacheTag(session.user.id));
  }

  return getOnboarding({ goalId, locale: getSupportedLocaleFromLanguage(lang) });
}

/** A ready deck never changes, so the learner's browser keeps it with the steps. */
async function loadWarmUp(warmUpId: string) {
  "use cache: private";

  return getWarmUp(warmUpId);
}

async function StepsContent({ params }: Props) {
  const { goalId, lang } = await params;

  if (!isUuid(goalId)) {
    return (
      <NotFoundPage>
        <OnboardingNotFound />
      </NotFoundPage>
    );
  }

  const [result, session] = await Promise.all([loadOnboarding({ goalId, lang }), getSession()]);

  if (result.status === "unauthorized") {
    return <StepsGate goalId={goalId} />;
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <OnboardingNotFound />
      </NotFoundPage>
    );
  }

  if (result.onboarding.goal.kind === "explain") {
    redirect({ href: `/explain/${goalId}`, locale: lang });
  }

  const { warmUp } = result.onboarding;

  // A planner failure must not block the earlier answers, and a deck that can't be read leaves the
  // wait without its card until the run names it.
  const [initialPlan, deck] = await Promise.all([
    (result.onboarding.steps[0] ?? "plan") === "plan" ? readRevealedPlan(goalId) : null,
    warmUp?.status === "ready" ? safeAsync(() => loadWarmUp(warmUp.id)) : null,
  ]);

  return (
    <OnboardingPage backHref="/today">
      <StepsClient
        initialPlan={initialPlan}
        deck={deck?.data?.status === "ready" ? deck.data.deck : null}
        {...toShownLearner(session)}
        onboarding={result.onboarding}
        planActions={{
          audience: {
            onChange: setGoalAudienceAction.bind(null, goalId),
            onRetry: retryGoalRebuildAction.bind(null, goalId),
          },
          change: changePlanAction.bind(null, goalId),
          chooseExamOption: chooseExamOptionAction.bind(null, goalId),
          chooseTools: choosePlanToolsAction.bind(null, goalId),
          decide: decidePlanChangeAction.bind(null, goalId),
          preview: previewPlanChangeAction.bind(null, goalId),
        }}
      />
    </OnboardingPage>
  );
}

export default function OnboardingStepsPage(props: Props) {
  return (
    <Suspense
      fallback={
        <OnboardingPage backHref="/today">
          <StepsSkeleton />
        </OnboardingPage>
      }
    >
      <StepsContent {...props} />
    </Suspense>
  );
}
