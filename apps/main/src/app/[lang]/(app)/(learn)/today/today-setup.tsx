import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { loadGoalSetup } from "../_components/load-goal-setup";
import { LazyTodayPreparingClient } from "./lazy-today-client";
import { TodayReveal } from "./today-reveal";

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
  const [t, setup] = await Promise.all([getExtracted(), loadGoalSetup(goalId)]);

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
      <TodayReveal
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
