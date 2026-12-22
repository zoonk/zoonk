import { LearnNoGoal } from "@/app/[lang]/(app)/(learn)/_components/learn-no-goal";
import { getTestGoal } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { FocusTestSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { JourneyPageBar } from "@zoonk/learner-web/components/learn/journey-page-bar";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import {
  TEST_GOAL_PARAM,
  getGoalFocusTestHref,
} from "@zoonk/learner-web/lib/focus-test/focus-test-href";
import { getGoalLevelTestHref } from "@zoonk/learner-web/lib/placement-test/level-check-href";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { readInitialPlacement } from "../start/initial-placement";
import { PlacementTestClient } from "./placement-test-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Test what you know") };
}

type Props = PageProps<"/[lang]/placement-test">;

async function PlacementTestContent({ searchParams }: Props) {
  const [locale, query] = await Promise.all([lang(), searchParams]);
  const named = query[TEST_GOAL_PARAM];
  const goal = Array.isArray(named) ? null : await getTestGoal(named);

  if (!goal) {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<JourneyPageBar root />}
        description={t("Skip lessons you already know")}
        next="/placement-test"
        title={t("Test what you know")}
      />
    );
  }

  if (goal.kind === "exam") {
    redirect({ href: named ? getGoalFocusTestHref(goal.id) : "/focus-test", locale });
    return null;
  }

  if (goal.kind === "language") {
    redirect({ href: named ? getGoalLevelTestHref(goal.id) : "/level-test", locale });
    return null;
  }

  const [plan, initial] = await Promise.all([getGoalPath(goal.id), readInitialPlacement(goal.id)]);
  const test = plan.status === "ready" ? plan.plan.placementTest : null;

  if (test?.kind !== "learn" || (!test.attempt && !test.offer && !test.result)) {
    redirect({ href: "/plan", locale });
    return null;
  }

  return (
    <OnboardingPage backHref="/plan">
      <PlacementTestClient
        goalId={goal.id}
        initial={initial}
        offer={test.offer}
        subject={goal.displayName}
      />
    </OnboardingPage>
  );
}

export default function PlacementTestPage(props: Props) {
  return (
    <Suspense
      fallback={
        <OnboardingPage backHref="/plan">
          <FocusTestSkeleton />
        </OnboardingPage>
      }
    >
      <PlacementTestContent {...props} />
    </Suspense>
  );
}
