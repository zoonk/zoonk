import "server-only";
import { isPlanReady } from "./_utils/apply-plan-change";
import { loadPlanAtToken } from "./_utils/plan-token";
import { refreshGoalPath } from "./refresh-goal-path";

export async function replanAfterPlacement({
  goalId,
  now,
  timeZone,
}: {
  goalId: string;
  now: Date;
  timeZone: string;
}): Promise<void> {
  const context = await loadPlanAtToken(goalId, { now, timeZone });

  if (!context || !isPlanReady(context)) {
    return;
  }

  await refreshGoalPath({ goalId, keepsOpenUndo: true, now, onConflict: "throw" });
}
