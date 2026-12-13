"use client";

import { useGoalSlots } from "@/components/learn/use-goal-slots";
import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { GoalSwitcher } from "@zoonk/learn/shell/goal-switcher";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { Suspense } from "react";
import { createOnboardingGoalsAction } from "../../(onboarding)/start/onboarding-actions";
import { useOnboardingNavigation } from "../../(onboarding)/start/use-onboarding-navigation";
import { type GoalMenuProps, PendingGoalMenu, getVisitorStart } from "./pending-goal-menu";
import { PrivateShellPlaceholder } from "./private-shell-placeholder";
import { switchGoal } from "./switch-goal";
import { toSwitcherGoals, toSwitcherWaitingGoals } from "./switcher-goals";

function PendingAppGoalMenu(props: GoalMenuProps) {
  return (
    <PendingGoalMenu
      {...props}
      skeleton={
        <PrivateShellPlaceholder>
          <div className="flex h-full items-center gap-2.5">
            <Skeleton className="size-4 shrink-0 rounded-sm" />
            <Skeleton className="h-3 w-24 rounded-sm" />
          </div>
        </PrivateShellPlaceholder>
      }
    />
  );
}

function GoalMenu({ placement, visitor }: GoalMenuProps) {
  const slots = useGoalSlots();
  const learner = useFrameLearner();
  const navigation = useOnboardingNavigation();

  if (learner.status === "visitor") {
    return getVisitorStart({ placement, visitor });
  }

  if (learner.status !== "ready") {
    return <PendingAppGoalMenu placement={placement} visitor={visitor} />;
  }

  const { goals, tier, waitingGoals } = learner.summary;
  const limit = getActiveGoalLimit(tier);
  const active = goals.filter((goal) => goal.status === "active" && goal.kind !== "explain").length;

  const overLimit = limit === null ? null : slots(active, limit).overLimit;

  const startWaiting = async ({
    pauseGoalId,
    waitingGoalId,
  }: {
    pauseGoalId?: string;
    waitingGoalId: string;
  }): Promise<boolean> => {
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

    navigation.toSteps(outcome.goalId);
    return true;
  };

  return (
    <GoalSwitcher
      activeGoalId={learner.summary.activeGoalId}
      explanationHref="/explain"
      exploreHref="/courses"
      goals={toSwitcherGoals(goals)}
      hasAccount={!learner.summary.identity.isAnonymous}
      newGoalHref="/start"
      onSelect={switchGoal}
      onStartWaiting={startWaiting}
      overLimit={overLimit}
      placement={placement}
      waitingGoals={toSwitcherWaitingGoals(waitingGoals)}
    />
  );
}

/** An explanation read to the end leaves the switcher: search finds it again. */
export function LearnGoalMenu(props: GoalMenuProps) {
  return (
    <Suspense fallback={<PendingAppGoalMenu {...props} />}>
      <GoalMenu {...props} />
    </Suspense>
  );
}
