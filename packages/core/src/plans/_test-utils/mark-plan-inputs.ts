import { db } from "@zoonk/db";
import { markPlansChanged } from "../../learner/_utils/mark-learner-changed";

export async function markPlanInputsUntil({
  planId,
  signal,
}: {
  planId: string;
  signal: AbortSignal;
}): Promise<void> {
  if (signal.aborted) {
    return;
  }

  await db.transaction((tx) => markPlansChanged(tx, { planIds: [planId] }));
  await markPlanInputsUntil({ planId, signal });
}
