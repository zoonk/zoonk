"use client";

import { type NamedOpening } from "@zoonk/core/brands/openings/contract";
import { type UnderstoodGoalView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { createContext, use, useState } from "react";

type DrawJob = (step: { job: NamedOpening; onChange: () => void }) => React.ReactNode;

/** The host draws it, since only an app with companies' jobs can start their plans. */
const JobStepContext = createContext<DrawJob | null>(null);

export const JobStepProvider = JobStepContext.Provider;

/**
 * Someone who names a job a company lists here is offered that job's own plan first. Changing it
 * brings back the goal as we understood it.
 */
export function JobStep({
  children,
  goals,
}: {
  children: React.ReactNode;
  goals: readonly UnderstoodGoalView[];
}) {
  const drawJob = use(JobStepContext);
  const [changing, setChanging] = useState(false);
  const [goal] = goals;

  return drawJob && goal?.job && goals.length === 1 && !changing
    ? drawJob({ job: goal.job, onChange: () => setChanging(true) })
    : children;
}
