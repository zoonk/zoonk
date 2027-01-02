import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { HomeAtRest } from "@zoonk/learn/home/home-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { LazyReadyLessons } from "../components/learn/lazy-ready-lessons";
import { loadGoalSetup } from "../frame/load-goal-setup";
import { getGoalSetupHref } from "../lib/goals/goal-start-hrefs";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";
import { HomeReveal } from "./home-reveal";
import { LazyHomePreparingClient } from "./lazy-home-client";

/** Setup left halfway, such as a test or a required answer, leads back to it. */
async function SetupLeft({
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
  return (
    <HomeAtRest
      banner={banner}
      bottomBar={
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={getGoalSetupHref(goalId)}>{action}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      }
      buddy={await getLearnerBuddy()}
      hasStages
      title={title}
    />
  );
}

export async function HomeSetup({ banner, goalId }: { banner: React.ReactNode; goalId: string }) {
  const [t, setup] = await Promise.all([getExtracted(), loadGoalSetup(goalId)]);

  if (!setup) {
    return null;
  }

  const {
    exam,
    firstLesson,
    goal,
    guide,
    plan,
    questionsLeft,
    readyLessons,
    required,
    test,
    userId,
  } = setup;

  if (required) {
    return (
      <SetupLeft action={t("Continue")} banner={banner} goalId={goalId} title={goal.displayName} />
    );
  }

  if (test) {
    return (
      <SetupLeft
        action={test.resultReady ? t("See your result") : t("Continue")}
        banner={banner}
        goalId={goalId}
        title={test.resultReady ? t("Your test result is ready") : t("Continue your test")}
      />
    );
  }

  // Around both, so the lessons opened while the plan is made stay open once it's ready.
  return (
    <LazyReadyLessons lessons={readyLessons} key={goal.id} origin={{ goalId: goal.id, home: true }}>
      {plan ? (
        <HomeReveal
          banner={banner}
          exam={exam}
          goal={{ displayName: goal.displayName, id: goal.id, kind: goal.kind }}
          guide={guide}
          initialPlan={plan}
          questionsLeft={questionsLeft}
          userId={userId}
        />
      ) : (
        <LazyHomePreparingClient
          banner={banner}
          firstLesson={firstLesson}
          goalId={goal.id}
          goalKind={goal.kind}
          hold={guide.lesson.hold}
        />
      )}
    </LazyReadyLessons>
  );
}
