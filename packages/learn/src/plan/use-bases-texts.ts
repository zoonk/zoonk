"use client";

import { useExtracted } from "next-intl";
import { type PlanBases } from "./base-choices";
import { usePlanScreen } from "./plan-context";

export function usePlanBases(): PlanBases | null {
  const { plan } = usePlanScreen();
  return plan.bases && plan.bases.items.length > 0 ? plan.bases : null;
}

export function useLessonCount() {
  const t = useExtracted();

  return (count: number): string =>
    t("{count, plural, =0 {# lessons} one {# lesson} other {# lessons}}", { count });
}
