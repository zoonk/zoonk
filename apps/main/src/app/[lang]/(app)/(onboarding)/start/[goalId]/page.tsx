import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "@zoonk/core/cache/tags";
import { getSession } from "@zoonk/core/users/get-session";
import {
  type OnboardingResult,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type InitialTest } from "@zoonk/learn/onboarding/onboarding-actions";
import {
  OnboardingColumn,
  OnboardingDescription,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingPage,
  OnboardingTitle,
} from "@zoonk/learn/onboarding/onboarding-frame";
import { StepsSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { AuthGate } from "@zoonk/learner-web/components/auth-gate";
import { LoginBarLink } from "@zoonk/learner-web/components/login-bar-link";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import {
  OVERVIEW_PARAM,
  REVEAL_PARAM,
  TAILOR_PARAM,
  getTailorHref,
} from "@zoonk/learner-web/lib/goals/goal-opens-href";
import { getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { readRevealedPlan } from "@zoonk/learner-web/lib/goals/revealed-plan";
import { readReadyLessons } from "@zoonk/learner-web/lib/ready-lessons/read-ready-lessons";
import { toPlacementOutcome } from "@zoonk/learner-web/onboarding/placement-outcome";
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

/** Logging in comes back to the same setup, tailoring included. */
async function StepsGate({ goalId, tailor }: { goalId: string; tailor: boolean }) {
  const t = await getExtracted();

  return (
    <OnboardingPage backHref="/" barEnd={<LoginBarLink className="lg:hidden" edge="end" />}>
      <OnboardingFrame>
        <OnboardingColumn>
          <OnboardingHeading>
            <OnboardingTitle>{t("Your plan")}</OnboardingTitle>
            <OnboardingDescription>
              {t("Your lessons in order, a few at a time.")}
            </OnboardingDescription>
          </OnboardingHeading>

          <AuthGate next={tailor ? getTailorHref(goalId) : getGoalSetupHref(goalId)} />
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingPage>
  );
}

/** Kept for the learner's browser, so a link's prefetch draws the steps; each answer expires it. */
async function loadOnboarding({
  goalId,
  lang,
  tailor,
}: {
  goalId: string;
  lang: string;
  tailor: boolean;
}) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(
      getGoalsCacheTag(session.user.id),
      getLearnerModelCacheTag(session.user.id),
      getLearningProfileCacheTag(session.user.id),
    );
  }

  return getPathOnboarding({
    goalId,
    includeCurrentTest: true,
    locale: getSupportedLocaleFromLanguage(lang),
    tailor,
  });
}

function toInitialTest({
  initialTest,
}: Extract<OnboardingResult, { status: "ready" }>): InitialTest | null {
  if (initialTest?.language) {
    return { kind: "language", view: initialTest.language };
  }

  return initialTest?.state
    ? { kind: "placement", view: toPlacementOutcome(initialTest.state) }
    : null;
}

async function StepsContent({ params, searchParams }: Props) {
  const [{ goalId, lang }, query] = await Promise.all([params, searchParams]);
  const tailor = query[TAILOR_PARAM] === "true";

  if (!isUuid(goalId)) {
    return <OnboardingNotFound />;
  }

  const [result, session] = await Promise.all([
    loadOnboarding({ goalId, lang, tailor }),
    getSession(),
  ]);

  if (result.status === "unauthorized") {
    return <StepsGate goalId={goalId} tailor={tailor} />;
  }

  if (result.status !== "ready") {
    return <OnboardingNotFound />;
  }

  if (result.onboarding.goal.kind === "explain") {
    redirect({ href: `/explain/${goalId}`, locale: lang });
  }

  const { onboarding } = result;

  // A planner failure must not block the earlier answers.
  const opensOnPlan = (onboarding.steps[0] ?? "plan") === "plan";

  // A plan is revealed once: with nothing left to ask, its goal lives on Today. See plan counts it
  // seen as it opens it, so the reveal that press opens still shows.
  if (onboarding.planRevealed && opensOnPlan && !tailor && query[REVEAL_PARAM] !== "true") {
    redirect({ href: "/today", locale: lang });
  }

  const [initialPlan, readyLessons] = await Promise.all([
    opensOnPlan ? readRevealedPlan(goalId) : null,
    readReadyLessons(goalId),
  ]);

  return (
    <OnboardingPage backHref="/today">
      <StepsClient
        initialPlan={initialPlan}
        initialTest={toInitialTest(result)}
        // The router keeps setup behind lesson 1, even when its return opens the same plan step.
        key={`${goalId}:${tailor}:${opensOnPlan}:${onboarding.firstLesson?.status === "done"}`}
        onboarding={onboarding}
        overview={query[OVERVIEW_PARAM] === "true"}
        questionsLeft={opensOnPlan && onboarding.canTailor}
        readyLessons={readyLessons}
        tailor={tailor}
        userId={session?.user.id ?? ""}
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
