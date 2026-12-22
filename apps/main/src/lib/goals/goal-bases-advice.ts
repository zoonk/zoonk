"use client";

import { type PathBasesAdvice } from "@zoonk/core/plans/plan-bases-advice-contract";
import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { safeAsync } from "@zoonk/utils/error";

/** Not a Server Action, so it never refreshes the page: it changes nothing. */
export async function getGoalBasesAdvice(goalId: string): Promise<PathBasesAdvice | null> {
  const contract = safeAsync(() => import("@zoonk/core/plans/plan-bases-advice-contract"));
  const response = await postFromBrowser({ path: `/v1/goals/${goalId}/plan/bases-advice` });

  if (!response?.ok) {
    return null;
  }

  const body: unknown = await response.json().catch(() => null);
  const { data: schemas } = await contract;
  return schemas?.pathBasesAdviceSchema.safeParse(body).data ?? null;
}
