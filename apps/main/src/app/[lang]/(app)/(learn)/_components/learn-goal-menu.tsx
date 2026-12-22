"use client";

import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { getGoalRoom } from "@zoonk/learn/shell/goal-room";
import { GoalSwitcher } from "@zoonk/learn/shell/goal-switcher";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { useFrameLearner } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { switchGoal } from "@zoonk/learner-web/frame/switch-goal";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { createOnboardingGoalsAction } from "@zoonk/learner-web/onboarding/onboarding-actions";
import { useOnboardingNavigation } from "@zoonk/learner-web/onboarding/use-onboarding-navigation";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { Suspense } from "react";
import { pauseGoal } from "./pause-goal";
import { type GoalMenuProps, PendingGoalMenu, getVisitorStart } from "./pending-goal-menu";
import { PrivateShellPlaceholder } from "./private-shell-placeholder";
import { toSwitcherGoals, toSwitcherWaitingGoals, useMenuStartsGoal } from "./switcher-goals";

/** The pages whose own goal box starts a goal, so a phone's bar doesn't offer "New goal" again. */
const GOAL_BOX_PATHS: ReadonlySet<string> = new Set(["/start", "/today"]);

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

type MenuProps = GoalMenuProps & { activeOnly?: boolean };

function GoalMenu({ activeOnly, placement, visitor }: MenuProps) {
  const learner = useFrameLearner();
  const navigation = useOnboardingNavigation();
  const playMissionDone = usePlayMissionDone();
  const pathname = usePathname();
  const { places } = useLearnerSite();
  const startsGoal = useMenuStartsGoal();

  if (placement !== "sidebar" && startsGoal && GOAL_BOX_PATHS.has(pathname)) {
    return null;
  }

  if (learner.status === "visitor") {
    return getVisitorStart({ placement, visitor });
  }

  if (learner.status !== "ready") {
    return <PendingAppGoalMenu placement={placement} visitor={visitor} />;
  }

  const { goals, tier, waitingGoals } = learner.summary;
  const limit = getActiveGoalLimit(tier);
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
      activeGoalId={learner.summary.activeGoalId}
      activeOnly={activeOnly}
      explanationHref="/explain"
      exploreHref={places.courses}
      goalRoom={goalRoom}
      goals={toSwitcherGoals(goals)}
      hasAccount={!learner.summary.identity.isAnonymous}
      newGoalHref="/start"
      onSelect={switchGoal}
      onStartWaiting={startWaiting}
      placement={placement}
      waitingGoals={toSwitcherWaitingGoals(waitingGoals)}
    />
  );
}

/** An explanation read to the end leaves the switcher: search finds it again. */
export function LearnGoalMenu(props: MenuProps) {
  return (
    <Suspense fallback={<PendingAppGoalMenu {...props} />}>
      <GoalMenu {...props} />
    </Suspense>
  );
}
