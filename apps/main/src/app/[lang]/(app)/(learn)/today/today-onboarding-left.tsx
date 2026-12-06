import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import { getOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TitleBuddy, TodayPageHeader } from "@zoonk/learn/today/today-at-rest";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";

type OnboardingLeft = { kind: "questions"; questions: number } | { kind: "reveal" };

/** Null while the plan is still being made: Today then follows its build like any other. */
export async function readOnboardingLeft(goalId: string): Promise<OnboardingLeft | null> {
  const result = await getOnboarding({ goalId });

  if (result.status !== "ready") {
    return null;
  }

  const { planReadiness, planRevealed, steps } = result.onboarding;
  const questions = steps.filter((step) => step !== "plan" && !isProfileQuestion(step)).length;

  if (questions > 0) {
    return { kind: "questions", questions };
  }

  return planReadiness.ready && !planRevealed ? { kind: "reveal" } : null;
}

/** A plan that isn't running yet: the buddy over where setup stands, and the bar to go on. */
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
