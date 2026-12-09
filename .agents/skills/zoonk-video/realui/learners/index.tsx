import { GoalEntry } from "@repo/packages/learn/src/onboarding/entry/goal-entry.tsx";
// The stage's views: ?view=learner-<screen>&learner=<id>&lang=<the learner's language>.
import { type OnboardingActions } from "@repo/packages/learn/src/onboarding/onboarding-actions.ts";
import { OnboardingFrame } from "@repo/packages/learn/src/onboarding/onboarding-frame.tsx";
import { OnboardingRailProvider } from "@repo/packages/learn/src/onboarding/onboarding-rail.tsx";
import { PlanReveal } from "@repo/packages/learn/src/onboarding/steps/plan-reveal.tsx";
import { type TodayActions } from "@repo/packages/learn/src/today/today-context.tsx";
import { TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { OnboardingShell, TabShell, actions, noop, type ViewProps } from "../learn/common";
import { daysLeft } from "../story";
import { getLearner } from "./learners";
import { revealedPlan, todayView } from "./view-models";

/** The goal box with the first `typed` characters of the learner's sentence (all of it by default). */
function GoalScreen({ q }: ViewProps) {
  const { goal } = getLearner(q.get("learner"));
  const typed = Number(q.get("typed") ?? goal.text.length);
  const value = goal.text.slice(0, Math.max(0, typed));

  return (
    <OnboardingShell>
      <GoalEntry
        defaultGoal={value}
        error={null}
        hasAccount
        key={value}
        onAttach={noop}
        onSubmit={noop}
        signUpHref="/login"
      />
    </OnboardingShell>
  );
}

/** "Your plan is ready": the first set as a line of stops, its lessons, and the path or the exam's subjects. */
function RevealScreen({ q }: ViewProps) {
  const learner = getLearner(q.get("learner"));
  const revealed = revealedPlan(learner);

  return (
    <OnboardingShell>
      <OnboardingRailProvider rail={null}>
        <OnboardingFrame bar={{ end: null, middle: null, onBack: undefined }}>
          <PlanReveal
            actions={actions<OnboardingActions>({
              getPlan: async () => ({ status: "ready", ...revealed }),
              markPlanRevealed: async () => true,
              readWarmUp: async () => null,
            })}
            firstLesson={null}
            goalId={learner.goalId}
            goalName={learner.goal.displayName}
            initialPlan={revealed}
            lessonHref={(id: string) => `/learn/${id}`}
            library={null}
            openStop={async () => true}
            run={null}
            toToday={noop}
          />
        </OnboardingFrame>
      </OnboardingRailProvider>
    </OnboardingShell>
  );
}

const TODAY_ACTIONS = actions<TodayActions>({
  completedLessonsHref: "/completed-lessons",
  examHref: "/exam",
  mistakesHref: "/mistakes",
  savedLessonsHref: "/saved-lessons",
  weekSummaryHref: "/logbook",
});

/** Today on the plan's first day, before any lesson. */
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
      missions={{ done: 0, total: 2 }}
      tab="today"
    >
      <TodayScreen actions={TODAY_ACTIONS} buddy={null} readAt={0} today={todayView(learner)} />
    </TabShell>
  );
}

export const views = {
  "learner-goal": GoalScreen,
  "learner-reveal": RevealScreen,
  "learner-today": TodayTab,
};
