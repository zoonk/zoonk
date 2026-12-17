import { hasQuestionsLeft } from "@/lib/goals/questions-left";
import { readRevealedPlan } from "@/lib/goals/revealed-plan";
import { listGoalSampleLessons } from "@/lib/goals/sample-lessons";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { getSession } from "@zoonk/core/users/get-session";
import {
  type PathOnboardingView,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { LazyTodayPreparingClient } from "./lazy-today-client";
import { LazyTodayReveal } from "./lazy-today-reveal";

/**
 * Kept with the tab's prefetch, like Plan's stage; goal and profile writes expire it. Setup's
 * questions never hold Today back.
 */
async function loadSetup(goalId: string) {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  cacheTag(getGoalsCacheTag(session.user.id), getLearningProfileCacheTag(session.user.id));

  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    return null;
  }

  const { onboarding } = result;
  const { firstLesson, goal, placement, planReadiness, planRevealed, steps } = onboarding;
  const ready = planReadiness.ready && !planRevealed;

  const [plan, questionsLeft, sampleLessons] = await Promise.all([
    ready ? readRevealedPlan(goalId) : null,
    ready && hasQuestionsLeft(onboarding),
    listGoalSampleLessons(goal),
  ]);

  return {
    firstLesson,
    goal,
    plan,
    questionsLeft,
    sampleLessons,
    test: steps[0] === "placement" && placement?.mode === "resume" ? placement : null,
    userId: session.user.id,
  };
}

async function TodayTest({
  banner,
  goalId,
  test,
}: {
  banner: React.ReactNode;
  goalId: string;
  test: NonNullable<PathOnboardingView["placement"]>;
}) {
  const [t, buddy] = await Promise.all([getExtracted(), getLearnerBuddy()]);

  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader
        art={<TitleBuddy buddy={buddy} />}
        title={test.resultReady ? t("Your test result is ready") : t("Continue your test")}
      />

      <BottomBar>
        <BottomBarActions>
          <EnterLink href={getGoalSetupHref(goalId)}>
            {test.resultReady ? t("See your result") : t("Continue")}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}

/**
 * A goal whose plan hasn't been shown yet: a test under way, the plan's reveal once it's ready, and
 * until then lesson 1, or what's on its way.
 */
export async function TodaySetup({ banner, goalId }: { banner: React.ReactNode; goalId: string }) {
  const setup = await loadSetup(goalId);

  if (!setup) {
    return null;
  }

  const { firstLesson, goal, plan, questionsLeft, sampleLessons, test, userId } = setup;

  if (test) {
    return <TodayTest banner={banner} goalId={goalId} test={test} />;
  }

  if (plan) {
    return (
      <LazyTodayReveal
        banner={banner}
        goal={{ displayName: goal.displayName, id: goal.id, kind: goal.kind }}
        initialPlan={plan}
        questionsLeft={questionsLeft}
        sampleLessons={sampleLessons}
        userId={userId}
      />
    );
  }

  return (
    <LazyTodayPreparingClient
      banner={banner}
      firstLesson={firstLesson}
      goalId={goal.id}
      goalKind={goal.kind}
      sampleLessons={sampleLessons}
    />
  );
}
