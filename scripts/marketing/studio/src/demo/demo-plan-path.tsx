"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanActions, PlanScreenProvider } from "@zoonk/learn/plan/plan-context";
import { SkippedList } from "@zoonk/learn/stages/skipped-sheet";
import { StagesPreview, toPreviewStages } from "@zoonk/learn/stages/stages-preview";

const nothing = () => Promise.resolve(null);

const DEMO_PLAN_ACTIONS: PlanActions = {
  addBack: () => Promise.resolve(null),
  adviseOnBases: nothing,
  change: nothing,
  chooseExamOption: nothing,
  decide: nothing,
  preview: nothing,
};

/** A plan as All stages draws it: its stages down one line, then what it skipped. */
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
        <StagesPreview stages={toPreviewStages(plan.stages)} />
        {plan.skipped.rows.length > 0 && <SkippedList rows={plan.skipped.rows} />}
      </div>
    </PlanScreenProvider>
  );
}
