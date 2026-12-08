import {
  changePlanAction,
  chooseExamOptionAction,
  choosePlanToolsAction,
  decidePlanChangeAction,
  previewPlanChangeAction,
} from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { readRevealedPlan } from "@/lib/goals/revealed-plan";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import { getSession } from "@zoonk/core/users/get-session";
import { getOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type GoalKind } from "@zoonk/db/enums";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { LazyTodayReveal } from "./lazy-today-reveal";

type OnboardingLeft =
  | { kind: "questions"; questions: number }
  | { goal: { displayName: string; kind: GoalKind }; kind: "reveal" };

/** Null while the plan is still being made: Today then follows its build like any other. */
export async function readOnboardingLeft(goalId: string): Promise<OnboardingLeft | null> {
  const result = await getOnboarding({ goalId });

  if (result.status !== "ready") {
    return null;
  }

  const { goal, planReadiness, planRevealed, steps } = result.onboarding;
  const questions = steps.filter((step) => step !== "plan" && !isProfileQuestion(step)).length;

  if (questions > 0) {
    return { kind: "questions", questions };
  }

  return planReadiness.ready && !planRevealed
    ? { goal: { displayName: goal.displayName, kind: goal.kind }, kind: "reveal" }
    : null;
}

/** The plan's reveal in Today's frame; null when the plan can't be read, so Today keeps its card. */
async function loadTodayReveal({
  banner,
  buddy,
  goal,
  goalId,
}: {
  banner: React.ReactNode;
  buddy: Awaited<ReturnType<typeof getLearnerBuddy>>;
  goal: { displayName: string; kind: GoalKind };
  goalId: string;
}) {
  const [initialPlan, session] = await Promise.all([readRevealedPlan(goalId), getSession()]);

  if (!initialPlan || !session) {
    return null;
  }

  return (
    <LazyTodayReveal
      banner={banner}
      buddy={buddy}
      goal={goal}
      goalId={goalId}
      initialPlan={initialPlan}
      isGuest={Boolean(session.user.isAnonymous)}
      planActions={{
        change: changePlanAction.bind(null, goalId),
        chooseExamOption: chooseExamOptionAction.bind(null, goalId),
        chooseTools: choosePlanToolsAction.bind(null, goalId),
        decide: decidePlanChangeAction.bind(null, goalId),
        preview: previewPlanChangeAction.bind(null, goalId),
      }}
      userId={session.user.id}
    />
  );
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
    const reveal = await loadTodayReveal({ banner, buddy, goal: left.goal, goalId: goal.id });

    if (reveal) {
      return reveal;
    }
  }

  const reveal = left.kind === "reveal";

  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader
        art={<TitleBuddy buddy={buddy} expression={reveal ? "cheer" : undefined} />}
        title={
          reveal
            ? t("Your plan is ready")
            : t({
                description:
                  "[setup-heading] Today's title while the learner still has questions to answer before their plan is made.",
                message: "Almost there",
              })
        }
      />

      {left.kind === "questions" && (
        <p className="text-muted-foreground font-mono text-sm tabular-nums">
          {t("{count, plural, one {# question left} other {# questions left}}", {
            count: left.questions,
          })}
        </p>
      )}

      <BottomBar>
        <BottomBarActions>
          <EnterLink href={href}>{reveal ? t("See plan") : t("Continue")}</EnterLink>
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}
