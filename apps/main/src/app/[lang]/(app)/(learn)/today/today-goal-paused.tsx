import { setGoalStatusAction } from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import { LearnGoalMenu } from "@/app/[lang]/(app)/(learn)/_components/learn-goal-menu";
import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { getActiveGoalPractice } from "@zoonk/core/goals/get-active-goal-settings";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { ResumeGoalBar } from "@zoonk/learn/journey/resume-goal-bar";
import {
  TitleBuddy,
  TodayAtRest,
  TodayPageHeader,
  TodayPractice,
} from "@zoonk/learn/today/today-at-rest";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FlagIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export async function TodayGoalPaused({ banner }: { banner: React.ReactNode }) {
  const [t, goal] = await Promise.all([getExtracted(), getCurrentGoal()]);

  if (goal?.status === "completed") {
    return (
      <TodayAtRest
        banner={banner}
        bottomBar={
          <BottomBar>
            <BottomBarActions>
              <EnterLink href="/start">{t("New goal")}</EnterLink>
            </BottomBarActions>
          </BottomBar>
        }
        icon={<FlagIcon />}
        sentence={t("You finished your {goal} goal.", { goal: goal.displayName })}
        title={t("Today")}
      />
    );
  }

  const [buddy, practice] = await Promise.all([
    getLearnerBuddy(),
    goal?.status === "paused" ? getActiveGoalPractice(goal.id) : null,
  ]);

  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader
        art={<TitleBuddy buddy={buddy} sleeping />}
        title={t({
          description: "[status] Today's title while the learner's goal is paused.",
          message: "Paused",
        })}
      />

      {practice && (
        <TodayPractice
          {...practice}
          className="min-[72rem]:flex"
          lessonsHref={getMenu("lessons").url}
          mistakes
          mistakesHref={getMenu("mistakes").url}
        />
      )}

      {goal ? (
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
        <BottomBar>
          <BottomBarActions>
            <EnterLink href="/start">{t("New goal")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}
