"use client";

import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { useState } from "react";
import { usePageVisit } from "../_utils/use-page-visit";
import { type DecideTutorPlanChange, TutorPlanChange } from "../conversation/tutor-plan-change";
import { usePlanScreen } from "./plan-context";

function BuddyProposals({
  proposals,
  decide,
}: {
  proposals: PlanChangeView[];
  decide: DecideTutorPlanChange;
}) {
  const [answers, setAnswers] = useState<PlanChangeView[]>([]);

  const pending = proposals.filter((proposal) => !answers.some(({ id }) => id === proposal.id));

  return [...answers, ...pending].map((change) => (
    <TutorPlanChange
      change={change}
      decide={decide}
      key={change.id}
      onAnswered={(saved) =>
        setAnswers((previous) => [...previous.filter(({ id }) => id !== saved.id), saved])
      }
    />
  ));
}

export function PlanBuddyProposals() {
  const { plan, tutor } = usePlanScreen();
  const { visit } = usePageVisit();

  if (!tutor?.decide) {
    return null;
  }

  return (
    <BuddyProposals
      decide={tutor.decide}
      key={`${plan.planId}:${visit}`}
      proposals={plan.buddyProposals ?? []}
    />
  );
}
