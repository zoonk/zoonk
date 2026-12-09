"use client";

import {
  type PathBasesAdvice,
  pathBasesAdviceSchema,
} from "@zoonk/core/plans/plan-bases-advice-contract";
import { postFromBrowser } from "../api/browser-api";

/** Not a Server Action, so it never refreshes the page: it changes nothing. */
export async function getGoalBasesAdvice(goalId: string): Promise<PathBasesAdvice | null> {
  const response = await postFromBrowser({ path: `/v1/goals/${goalId}/plan/bases-advice` });

  if (!response?.ok) {
    return null;
  }

  return pathBasesAdviceSchema.safeParse(await response.json().catch(() => null)).data ?? null;
}
