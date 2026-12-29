"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Suspense } from "react";
import { CompanyHomeLink } from "../company/company-home-link";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { usePathname } from "../i18n/navigation";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { useLearnerParts } from "./learner-parts";
import { type GoalMenuProps, PendingGoalMenu, getVisitorStart } from "./pending-goal-menu";
import { PrivateShellPlaceholder } from "./private-shell-placeholder";
import { toSwitcherGoals, useMenuStartsGoal } from "./switcher-goals";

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
  const drawParts = useLearnerParts(learner);
  const pathname = usePathname();
  const { company } = useLearnerSite();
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

  if (learner.status !== "ready" || !drawParts) {
    return <PendingAppGoalMenu placement={placement} visitor={visitor} />;
  }

  return drawParts((parts) => (
    <parts.LearnerGoalMenu
      activeOnly={activeOnly}
      placement={placement}
      summary={learner.summary}
    />
  ));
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
