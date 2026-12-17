"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type JourneyPathLinks } from "@zoonk/learn/journey/journey-links";
import { JourneyPathList } from "@zoonk/learn/journey/journey-path-list";
import { PlanSkipped } from "@zoonk/learn/journey/plan-skipped";
import { type PlanActions, PlanScreenProvider } from "@zoonk/learn/plan/plan-context";

const nothing = () => Promise.resolve(null);

/** The Plan's own actions, none of which does anything on a demo: nothing is saved. */
const DEMO_PLAN_ACTIONS: PlanActions = {
  addBack: () => Promise.resolve(false),
  adviseOnBases: nothing,
  change: nothing,
  chooseExamOption: nothing,
  chooseTools: nothing,
  decide: nothing,
  preview: nothing,
};

const DEMO_PATH_LINKS: JourneyPathLinks = {
  call: () => "#",
  challenge: () => "#",
  chapter: () => "#",
  exam: null,
};

/** A plan's path as the Plan draws it: its numbered stages, the goal's flag, then what it skipped. */
export function DemoPlanPath({ goal, plan }: { goal: string; plan: PlanPathView }) {
  return (
    <PlanScreenProvider
      value={{
        actions: DEMO_PLAN_ACTIONS,
        goal: { displayName: goal, kind: "learn", timeZone: null },
        plan,
        shareHref: "#",
      }}
    >
      <div className="flex flex-col gap-6 pb-6">
        <JourneyPathList links={DEMO_PATH_LINKS} />
        <PlanSkipped />
      </div>
    </PlanScreenProvider>
  );
}
