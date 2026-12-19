import { type TodayActions } from "@repo/packages/learn/src/today/today-context.tsx";
import { TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { MISSION_LINKS, TabShell, actions, type ViewProps } from "../learn/common";
import { GoalBox } from "../learn/goal-entry";
import { ReadyPlan } from "../learn/onboarding";
import { daysLeft } from "../story";
import { getLearner } from "./learners";
import { goalView, revealedPlan, todayView } from "./view-models";

/** The goal box with the first `typed` characters of the learner's sentence (all of it by default). */
function GoalScreen({ q }: ViewProps) {
  const { goal } = getLearner(q.get("learner"));
  const typed = Number(q.get("typed") ?? goal.text.length);
  const value = goal.text.slice(0, Math.max(0, typed));

  return <GoalBox hasAccount value={value} />;
}

function RevealScreen({ q }: ViewProps) {
  const learner = getLearner(q.get("learner"));
  return (
    <ReadyPlan
      goal={goalView(learner)}
      revealed={revealedPlan(learner)}
      answers={learner.choice ? [learner.choice.picked] : []}
    />
  );
}

const TODAY_ACTIONS = actions<TodayActions>({
  examHref: "/exam",
  lessonsHref: "/lessons",
  missionLinks: MISSION_LINKS,
  mistakesHref: "/mistakes",
  weekSummaryHref: "/logbook",
});

/** Today on the plan's first day; `done` finishes that many of its first lessons. */
function TodayTab({ q }: ViewProps) {
  const learner = getLearner(q.get("learner"));

  return (
    <TabShell
      goal={{
        id: learner.goalId,
        kind: learner.goal.kind,
        languageFlag: learner.goal.languageFlag,
        daysLeft: daysLeft(learner.goal.examDate),
        targetLanguage: learner.goal.targetLanguage,
        targetRegion: learner.goal.targetRegion,
        displayName: learner.goal.displayName,
      }}
      missions={null}
      tab="today"
    >
      <TodayScreen
        actions={TODAY_ACTIONS}
        buddy={null}
        readAt={0}
        today={todayView(learner, Number(q.get("done") ?? 0))}
      />
    </TabShell>
  );
}

export const views = {
  "learner-goal": GoalScreen,
  "learner-reveal": RevealScreen,
  "learner-today": TodayTab,
};
