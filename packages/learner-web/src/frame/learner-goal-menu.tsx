"use client";

import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { getGoalRoom } from "@zoonk/learn/shell/goal-room";
import { GoalSwitcher } from "@zoonk/learn/shell/goal-switcher";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { CompanyName } from "../company/company-home-link";
import { useLearnerSite } from "../components/learn/learner-site";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { createOnboardingGoalsAction } from "../onboarding/onboarding-actions";
import { useOnboardingNavigation } from "../onboarding/use-onboarding-navigation";
import { pauseGoal } from "./pause-goal";
import { type GoalMenuProps } from "./pending-goal-menu";
import { switchGoal } from "./switch-goal";
import { toSwitcherGoals, toSwitcherWaitingGoals } from "./switcher-goals";

/** The learner's goals, to change to another or start one. */
export function LearnerGoalMenu({
  activeOnly,
  placement,
  summary,
}: Pick<GoalMenuProps, "placement"> & { activeOnly?: boolean; summary: LearnerSummary }) {
  const navigation = useOnboardingNavigation();
  const playMissionDone = usePlayMissionDone();
  const { company, homeHref, places } = useLearnerSite();
  const { goals, tier, waitingGoals } = summary;
  // A company's site knows only its own goals; its box answers when there's no room for another.
  const limit = company ? null : getActiveGoalLimit(tier);
  const active = goals.filter((goal) => goal.status === "active" && goal.kind !== "explain").length;
  const goalRoom = limit === null ? null : getGoalRoom({ active, limit });

  const startWaiting = async ({
    pauseGoalId,
    waitingGoalId,
  }: {
    pauseGoalId?: string;
    waitingGoalId: string;
  }): Promise<boolean> => {
    if (pauseGoalId && goalRoom && goalRoom.pauses > 1) {
      return pauseGoal(pauseGoalId);
    }

    const waiting = waitingGoals.find((goal) => goal.id === waitingGoalId);

    if (!waiting) {
      return false;
    }

    const answered = await answerHere(
      noteAppWrite(
        createOnboardingGoalsAction({
          ...waiting.input,
          pauseGoalId,
          timeZone: getLocalTimeZone(),
        }),
      ),
      openingHere(),
    );

    if (typeof answered === "string") {
      return answered === "left";
    }

    const outcome = answered.answer;

    if (outcome.status !== "created") {
      return false;
    }

    playMissionDone(outcome.onboardingMissions, () =>
      navigation.toGoal(outcome.goalId, { kind: "setup" }),
    );

    return true;
  };

  return (
    <GoalSwitcher
      activeGoalId={summary.activeGoalId}
      activeOnly={activeOnly}
      explanationHref="/explain"
      exploreHref={places.courses}
      goalRoom={goalRoom}
      goals={toSwitcherGoals(goals).map((goal) => ({
        ...goal,
        company: company ? null : goal.company,
        progress: goal.id === summary.activeGoalId ? summary.progress : null,
      }))}
      hasAccount={!summary.identity.isAnonymous}
      newGoalHref={company ? homeHref : "/start"}
      onSelect={switchGoal}
      onStartWaiting={startWaiting}
      placement={placement}
      title={company && <CompanyName company={company} />}
      waitingGoals={toSwitcherWaitingGoals(waitingGoals)}
    />
  );
}
