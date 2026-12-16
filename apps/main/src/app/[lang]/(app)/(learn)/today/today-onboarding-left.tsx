import { readRevealedPlan } from "@/lib/goals/revealed-plan";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { getSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { LazyTodayReveal } from "./lazy-today-reveal";

type OnboardingLeft =
  | { kind: "questions"; questions: number }
  | { kind: "test"; resultReady: boolean }
  | { goalName: string; kind: "reveal" };

/**
 * Null while the plan is still being made: Today then follows its build like any other. Kept with
 * the tab's prefetch, like Plan's stage; goal and profile writes expire it.
 */
export async function readOnboardingLeft(goalId: string): Promise<OnboardingLeft | null> {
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

  const { goal, placement, planReadiness, planRevealed, steps } = result.onboarding;

  if (steps[0] === "placement" && placement?.mode === "resume") {
    return { kind: "test", resultReady: placement.resultReady === true };
  }

  const questions = steps.filter((step) => step !== "plan" && !isProfileQuestion(step)).length;

  if (questions > 0) {
    return { kind: "questions", questions };
  }

  return planReadiness.ready && !planRevealed
    ? { goalName: goal.displayName, kind: "reveal" }
    : null;
}

/** The plan's reveal in Today's frame; null when the plan can't be read, so Today keeps its card. */
async function loadTodayReveal({
  banner,
  goalId,
  goalName,
}: {
  banner: React.ReactNode;
  goalId: string;
  goalName: string;
}) {
  const [initialPlan, session] = await Promise.all([readRevealedPlan(goalId), getSession()]);

  return initialPlan && session ? (
    <LazyTodayReveal
      banner={banner}
      goalId={goalId}
      goalName={goalName}
      initialPlan={initialPlan}
      userId={session.user.id}
    />
  ) : null;
}

/**
 * A plan that isn't running yet: its reveal once it's ready, so lesson 1 is one press away;
 * otherwise the buddy over the questions left, and the bar to go on.
 */
export async function TodayOnboardingLeft({
  banner,
  goal,
  left,
}: {
  banner: React.ReactNode;
  goal: { id: string };
  left: OnboardingLeft;
}) {
  const [t, buddy] = await Promise.all([getExtracted(), getLearnerBuddy()]);
  const href = `/start/${goal.id}`;

  if (left.kind === "reveal") {
    const reveal = await loadTodayReveal({ banner, goalId: goal.id, goalName: left.goalName });

    if (reveal) {
      return reveal;
    }
  }

  const reveal = left.kind === "reveal";

  const testTitle =
    left.kind === "test" && left.resultReady
      ? t("Your test result is ready")
      : t("Continue your test");

  const action = reveal ? t("See plan") : t("Continue");

  const setupTitle = reveal
    ? t("Your plan is ready")
    : t({
        description:
          "[setup-heading] Today's title while the learner still has questions to answer before their plan is made.",
        message: "Almost there",
      });

  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader
        art={<TitleBuddy buddy={buddy} expression={reveal ? "cheer" : undefined} />}
        title={left.kind === "test" ? testTitle : setupTitle}
      />

      {left.kind === "test" && !left.resultReady && <p>{t("Your answers are saved.")}</p>}
      {left.kind === "questions" && (
        <p className="text-muted-foreground font-mono text-sm tabular-nums">
          {t("{count, plural, one {# question left} other {# questions left}}", {
            count: left.questions,
          })}
        </p>
      )}

      <BottomBar>
        <BottomBarActions>
          <EnterLink href={href}>
            {left.kind === "test" && left.resultReady ? t("See your result") : action}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}
