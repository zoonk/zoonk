import { getGoalsCacheTag, getLearnerModelCacheTag } from "@zoonk/core/cache/tags";
import { getTestGoal } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { FocusTestSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { JourneyPageBar } from "../components/learn/journey-page-bar";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { TEST_GOAL_PARAM } from "../lib/focus-test/focus-test-href";
import { LEVEL_TEST_OUT_PARAM } from "../lib/placement-test/level-check-href";
import { LevelTestClient } from "./level-test-client";
import { readLevelTestView } from "./level-test-view";

export async function getLevelTestMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Language level test") };
}

type Props = RouteProps;

async function readInitialLevelTest(goalId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getGoalsCacheTag(session.user.id), getLearnerModelCacheTag(session.user.id));
  }

  return readLevelTestView(goalId);
}

async function LevelTestContent({ searchParams }: Props) {
  const [locale, query] = await Promise.all([lang(), searchParams]);
  const named = query[TEST_GOAL_PARAM];
  const goal = Array.isArray(named) ? null : await getTestGoal(named);

  if (!goal) {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<JourneyPageBar root />}
        description={t("Find your level and skip what you know")}
        next="/level-test"
        title={t("Language level test")}
      />
    );
  }

  const [plan, initial] = await Promise.all([getGoalPath(goal.id), readInitialLevelTest(goal.id)]);
  const test = plan.status === "ready" ? plan.plan.placementTest : null;

  if (test?.kind !== "language" || !goal.targetLanguage) {
    redirect({ href: "/plan", locale });
    return null;
  }

  return (
    <OnboardingPage backHref="/plan">
      <LevelTestClient
        goalId={goal.id}
        initial={initial}
        testOutFirst={query[LEVEL_TEST_OUT_PARAM] !== undefined}
        targetLanguage={goal.targetLanguage}
        testOutLevel={test.nextTestOutLevel}
      />
    </OnboardingPage>
  );
}

export function LevelTestPage(props: Props) {
  return (
    <Suspense
      fallback={
        <OnboardingPage backHref="/plan">
          <FocusTestSkeleton />
        </OnboardingPage>
      }
    >
      <LevelTestContent {...props} />
    </Suspense>
  );
}
