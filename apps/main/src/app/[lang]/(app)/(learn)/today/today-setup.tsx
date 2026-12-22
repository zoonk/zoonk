import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { getSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { readRevealedPlan } from "@zoonk/learner-web/lib/goals/revealed-plan";
import { getLearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";
import { readReadyLessons } from "@zoonk/learner-web/lib/ready-lessons/read-ready-lessons";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { LazyTodayPreparingClient } from "./lazy-today-client";
import { LazyTodayReveal } from "./lazy-today-reveal";

/** Kept with the tab's prefetch, like Plan's stage; goal and profile writes expire it. */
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

  const {
    canTailor,
    firstLesson,
    goal,
    guide,
    placement,
    planReadiness,
    planRevealed,
    required,
    steps,
  } = onboarding;

  const ready = planReadiness.ready && !planRevealed;

  const [plan, readyLessons] = await Promise.all([
    ready ? readRevealedPlan(goalId) : null,
    readReadyLessons(goal.id),
  ]);

  return {
    firstLesson,
    goal,
    guide,
    plan,
    questionsLeft: canTailor,
    readyLessons,
    required: required.length > 0,
    test: steps[0] === "placement" && placement?.mode === "resume" ? placement : null,
    userId: session.user.id,
  };
}

/** Setup left halfway, such as a test or a required answer, leads back to it. */
async function TodaySetupLeft({
  action,
  banner,
  goalId,
  title,
}: {
  action: string;
  banner: React.ReactNode;
  goalId: string;
  title: string;
}) {
  const buddy = await getLearnerBuddy();

  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader art={<TitleBuddy buddy={buddy} />} title={title} />

      <BottomBar>
        <BottomBarActions>
          <EnterLink href={getGoalSetupHref(goalId)}>{action}</EnterLink>
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}

export async function TodaySetup({ banner, goalId }: { banner: React.ReactNode; goalId: string }) {
  const [t, setup] = await Promise.all([getExtracted(), loadSetup(goalId)]);

  if (!setup) {
    return null;
  }

  const { firstLesson, goal, guide, plan, questionsLeft, readyLessons, required, test, userId } =
    setup;

  if (required) {
    return (
      <TodaySetupLeft
        action={t("Continue")}
        banner={banner}
        goalId={goalId}
        title={goal.displayName}
      />
    );
  }

  if (test) {
    return (
      <TodaySetupLeft
        action={test.resultReady ? t("See your result") : t("Continue")}
        banner={banner}
        goalId={goalId}
        title={test.resultReady ? t("Your test result is ready") : t("Continue your test")}
      />
    );
  }

  if (plan) {
    return (
      <LazyTodayReveal
        banner={banner}
        goal={{ displayName: goal.displayName, id: goal.id, kind: goal.kind }}
        guide={guide}
        initialPlan={plan}
        questionsLeft={questionsLeft}
        readyLessons={readyLessons}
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
      readyLessons={readyLessons}
    />
  );
}
