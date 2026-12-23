"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LearnerHomeLink } from "../components/learn/learner-home-link";
import { VisitorLook } from "../components/learner/visitor-look";

type Placement = "bar" | "sidebar";

/** In the sidebar the logo starts on the items' icon edge. */
function SidebarHomeLink() {
  return (
    <span className="flex px-2">
      <LearnerHomeLink />
    </span>
  );
}

export type GoalMenuProps = {
  placement?: Placement;
  /** What someone without a session gets in the menu's place; the logo when left out. */
  visitor?: React.ReactNode;
};

export function getVisitorStart({ placement, visitor }: GoalMenuProps): React.ReactNode {
  if (visitor) {
    return visitor;
  }

  return placement === "sidebar" ? <SidebarHomeLink /> : <LearnerHomeLink />;
}

/** Holds the menu's room while the learner loads; a browser with no session shows `visitor` there. */
export function PendingGoalMenu({
  placement = "bar",
  skeleton,
  visitor,
}: GoalMenuProps & { skeleton?: React.ReactNode }) {
  return (
    <>
      <VisitorLook>{getVisitorStart({ placement, visitor })}</VisitorLook>
      <div
        aria-hidden="true"
        className={cn(
          "signed-in:block hidden",
          placement === "sidebar" ? "h-8 w-full px-2" : "h-9",
        )}
      >
        {skeleton}
      </div>
    </>
  );
}
