import { LearnNoGoal } from "@/app/[lang]/(app)/(learn)/_components/learn-no-goal";
import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { redirect } from "@/i18n/navigation";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { getGoalSubject } from "@zoonk/learn/onboarding/goal-subject";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { FocusTestSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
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

async function PlacementTestContent() {
  const [locale, list] = await Promise.all([lang(), listCurrentUserGoalPaths()]);
  const goal = list?.goals.find((candidate) => candidate.id === list.activeGoalId) ?? null;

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
    redirect({ href: "/focus-test", locale });
    return null;
  }

  if (goal.kind === "language") {
    redirect({ href: "/level-test", locale });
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
        subject={getGoalSubject(goal, locale)}
      />
    </OnboardingPage>
  );
}

export default function PlacementTestPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(onboarding)/placement-test/page.tsx" />
      <Suspense
        fallback={
          <OnboardingPage backHref="/plan">
            <FocusTestSkeleton />
          </OnboardingPage>
        }
      >
        <PlacementTestContent />
      </Suspense>
    </>
  );
}
