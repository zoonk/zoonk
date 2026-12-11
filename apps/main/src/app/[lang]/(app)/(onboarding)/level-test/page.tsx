import { LearnNoGoal } from "@/app/[lang]/(app)/(learn)/_components/learn-no-goal";
import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { redirect } from "@/i18n/navigation";
import { LEVEL_TEST_OUT_PARAM } from "@/lib/placement-test/level-check-href";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "@zoonk/core/cache/tags";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { getSession } from "@zoonk/core/users/get-session";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { FocusTestSkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LevelTestClient } from "./level-test-client";
import { readLevelTestView } from "./level-test-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Language level test") };
}

type Props = PageProps<"/[lang]/level-test">;

/**
 * Kept for the learner's browser, so the Plan's link draws the test where it stands; each answer
 * expires it, and the test reads it again as it opens.
 */
async function readInitialLevelTest(goalId: string) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getGoalsCacheTag(session.user.id), getLearnerModelCacheTag(session.user.id));
  }

  return readLevelTestView(goalId);
}

async function LevelTestContent({ searchParams }: Props) {
  const [locale, list, query] = await Promise.all([
    lang(),
    listCurrentUserGoalPaths(),
    searchParams,
  ]);

  const goal = list?.goals.find((candidate) => candidate.id === list.activeGoalId) ?? null;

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

export default function LevelTestPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/(app)/(onboarding)/level-test/page.tsx" />
      <Suspense
        fallback={
          <OnboardingPage backHref="/plan">
            <FocusTestSkeleton />
          </OnboardingPage>
        }
      >
        <LevelTestContent {...props} />
      </Suspense>
    </>
  );
}
