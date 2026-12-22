"use client";

import { type PlanWatch } from "@zoonk/core/plans/plan-changed-since-contract";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { hasPlanChangedAction } from "./plan-changes-action";

/** Asking what changed costs a few small queries, where reading the Plan or Today costs a couple hundred. */
export function useRefreshOnPlanChange({
  goalId,
  readAt,
  watch,
}: {
  goalId: string;
  readAt: number;
  watch: PlanWatch;
}) {
  const router = useRouter();

  return async () => {
    if (await hasPlanChangedAction({ goalId, since: readAt, watch })) {
      router.refresh();
    }
  };
}
