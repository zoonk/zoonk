"use client";

import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { getGoalRoom } from "@zoonk/learn/shell/goal-room";
import { GoalSwitcher } from "@zoonk/learn/shell/goal-switcher";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { Suspense } from "react";
import { CompanyHomeLink, CompanyName } from "../company/company-home-link";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { usePathname } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { createOnboardingGoalsAction } from "../onboarding/onboarding-actions";
import { useOnboardingNavigation } from "../onboarding/use-onboarding-navigation";
import { pauseGoal } from "./pause-goal";
import { type GoalMenuProps, PendingGoalMenu, getVisitorStart } from "./pending-goal-menu";
import { PrivateShellPlaceholder } from "./private-shell-placeholder";
import { switchGoal } from "./switch-goal";
import { toSwitcherGoals, toSwitcherWaitingGoals, useMenuStartsGoal } from "./switcher-goals";

/** The pages whose own goal box starts a goal, so a phone's bar doesn't offer "New goal" again. */
const GOAL_BOX_PATHS: ReadonlySet<string> = new Set(["/start", "/learn"]);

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

/** On a company's site its name is the menu only for someone with a plan to change to. */
function hasSeveralPlans(learner: LearnerSummaryState): boolean {
  return (
    learner.status === "ready" &&
    toSwitcherGoals(learner.summary.goals).filter((goal) => goal.kind !== "explain").length > 1
  );
}

type MenuProps = GoalMenuProps & { activeOnly?: boolean };

function GoalMenu({ activeOnly, placement, visitor }: MenuProps) {
  const learner = useFrameLearner();
  const navigation = useOnboardingNavigation();
  const playMissionDone = usePlayMissionDone();
  const pathname = usePathname();
  const { company, homeHref, places } = useLearnerSite();
  const startsGoal = useMenuStartsGoal();

  if (company && !hasSeveralPlans(learner)) {
    return <CompanyHomeLink className={placement === "sidebar" ? "px-2" : undefined} />;
  }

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
      activeGoalId={learner.summary.activeGoalId}
      activeOnly={activeOnly}
      explanationHref="/explain"
      exploreHref={places.courses}
      goalRoom={goalRoom}
      goals={toSwitcherGoals(goals).map((goal) => ({
        ...goal,
        company: company ? null : goal.company,
        progress: goal.id === learner.summary.activeGoalId ? learner.summary.progress : null,
      }))}
      hasAccount={!learner.summary.identity.isAnonymous}
      newGoalHref={company ? homeHref : "/start"}
      onSelect={switchGoal}
      onStartWaiting={startWaiting}
      placement={placement}
      title={company && <CompanyName company={company} />}
      waitingGoals={toSwitcherWaitingGoals(waitingGoals)}
    />
  );
}

/** An explanation read to the end leaves the switcher: search finds it again. */
export function LearnGoalMenu(props: MenuProps) {
  const { company } = useLearnerSite();

  const pending = company ? (
    <CompanyHomeLink className={props.placement === "sidebar" ? "px-2" : undefined} />
  ) : (
    <PendingAppGoalMenu {...props} />
  );

  return (
    <Suspense fallback={pending}>
      <GoalMenu {...props} />
    </Suspense>
  );
}
