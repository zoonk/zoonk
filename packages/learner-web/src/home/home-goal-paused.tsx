import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { HomeAtRest } from "@zoonk/learn/home/home-at-rest";
import { ResumeGoalBar } from "@zoonk/learn/stages/resume-goal-bar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { setGoalStatusAction } from "../frame/goal-status-action";
import { LearnGoalMenu } from "../frame/learn-goal-menu";
import { Link } from "../i18n/navigation";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";

async function NewGoalBar() {
  const t = await getExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink href="/start">{t("New goal")}</EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}

/** The current goal is paused or over, so there's nothing to study in it until the learner says so. */
export async function HomeGoalPaused({ banner }: { banner: React.ReactNode }) {
  const [t, goal, buddy] = await Promise.all([getExtracted(), getCurrentGoal(), getLearnerBuddy()]);

  if (goal?.status === "completed") {
    return (
      <HomeAtRest
        banner={banner}
        bottomBar={<NewGoalBar />}
        buddy={buddy}
        hasStages
        title={t("You finished your {goal} goal.", { goal: goal.displayName })}
      />
    );
  }

  return (
    <HomeAtRest
      banner={banner}
      bottomBar={
        goal ? (
          <ResumeGoalBar
            activeGoals={<LearnGoalMenu activeOnly />}
            key={goal.id}
            onResume={setGoalStatusAction.bind(null, goal.id, "active")}
          >
            <Link className={buttonVariants({ size: "xl", variant: "outline" })} href="/start">
              {t("New goal")}
            </Link>
          </ResumeGoalBar>
        ) : (
          <NewGoalBar />
        )
      }
      buddy={buddy}
      hasStages={goal !== null}
      sleeping
      title={t({
        description: "[status] Learn's title while the learner's goal is paused.",
        message: "Paused",
      })}
    />
  );
}
