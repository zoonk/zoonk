"use client";

import { createContext, use } from "react";

/** Answers whether it opened: not for somebody who can't start the plan, or once there is one. */
export type OpenPlan = () => Promise<boolean>;

export const PlanSheetContext = createContext<OpenPlan>(() => Promise.resolve(false));

/** For whatever only a plan is missing for, so a press that can't be done leads to what it needs. */
export function usePlanSheet(): OpenPlan {
  return use(PlanSheetContext);
}
